
import asyncio
import json
from datetime import date
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select

from app.auth import hash_password
from app.database import async_session, engine
from app.models import AutoPhotos, Autos, Clients, Dealers, Deals, Marks, Models

DATA_FILE = Path(__file__).parent / "seed_data.json"


def to_date(value: str | None) -> date | None:
    return date.fromisoformat(value) if value else None


async def seed():
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))

    # bcrypt медленный, а пароль у всех тестовых аккаунтов одинаковый,
    # поэтому хешируем каждый уникальный пароль один раз
    hashes: dict[str, str] = {}

    def hashed(password: str) -> str:
        if password not in hashes:
            hashes[password] = hash_password(password)
        return hashes[password]

    async with async_session() as db:
        # 0. Защита от повторного запуска
        phones = [c["phone_client"] for c in data["clients"]]
        vins = [c["vin"] for c in data["cars"]]
        res = await db.execute(select(Clients.phone_client).where(Clients.phone_client.in_(phones)))
        found_phones = res.scalars().all()
        res = await db.execute(select(Autos.vin).where(Autos.vin.in_(vins)))
        found_vins = res.scalars().all()
        if found_phones or found_vins:
            print(f"Уже есть в БД: клиентов {len(found_phones)}, машин {len(found_vins)}. Ничего не добавлено.")
            return

        # 1. Марки: get-or-create по имени
        mark_id: dict[str, int] = {}
        for name in data["marks"]:
            res = await db.execute(select(Marks).where(Marks.name_mark == name))
            mark = res.scalar_one_or_none()
            if mark is None:
                mark = Marks(name_mark=name)
                db.add(mark)
                await db.flush()
            mark_id[name] = mark.mark_id

        # 2. Модели: ключ (марка, модель), т.к. название модели само по себе не уникально
        model_id: dict[tuple[str, str], int] = {}
        for m in data["models"]:
            res = await db.execute(
                select(Models).where(Models.id_mark == mark_id[m["mark"]], Models.name_model == m["name"])
            )
            model = res.scalar_one_or_none()
            if model is None:
                model = Models(id_mark=mark_id[m["mark"]], name_model=m["name"])
                db.add(model)
                await db.flush()
            model_id[(m["mark"], m["name"])] = model.id_model

        # 3. Дилеры и клиенты: пачкой, один flush на каждую таблицу
        dealers = [
            Dealers(
                name_dealer=d["name_dealer"],
                phone_dealer=d["phone_dealer"],
                address_dealer=d["address_dealer"],
                password=hashed(d["password"]),
            )
            for d in data["dealers"]
        ]
        clients = [
            Clients(
                name_client=c["name_client"],
                phone_client=c["phone_client"],
                email=c["email"],
                address_client=c["address_client"],
                discount=Decimal(c["discount"]),
                password=hashed(c["password"]),
            )
            for c in data["clients"]
        ]
        db.add_all(dealers + clients)
        await db.flush()
        dealer_id = {d.phone_dealer: d.id_dealer for d in dealers}
        client_id = {c.phone_client: c.id_client for c in clients}

        # 4. Машины, фото кладём через relationship (id_auto подставится сам)
        cars = []
        for c in data["cars"]:
            car = Autos(
                id_model=model_id[(c["mark"], c["model"])],
                vin=c["vin"],
                price=Decimal(c["price"]),
                year_release=c["year_release"],
                mileage=c["mileage"],
                date_to_sale=to_date(c["date_to_sale"]),
                status=c["status"],
                engine_type=c["engine_type"],
                engine_capacity=Decimal(c["engine_capacity"]),
                transmission=c["transmission"],
                drive_type=c["drive_type"],
                color=c["color"],
                description=c["description"],
            )
            if c.get("photo"):
                car.photos = [AutoPhotos(photo_path=c["photo"])]
            cars.append(car)
        db.add_all(cars)
        await db.flush()
        auto_id = {car.vin: car.id_auto for car in cars}

        # 5. Сделки: id берём из словарей по телефону / VIN
        deals = [
            Deals(id_client=client_id[d['client_phone']],
                  id_auto=auto_id[d['vin']],
                  id_dealer=dealer_id[d['dealer_phone']] if d['dealer_phone'] else None,
                  deal_status=d['deal_status'],
                  date_deal=to_date(d['date_deal']),
                  date_sale=to_date(d['date_sale']),
                  sold_price=Decimal(d['sold_price'])
                  )
                  for d in data['deals']
        ]
        db.add_all(deals)

        await db.commit()
        print(f"Готово: марок {len(mark_id)}, моделей {len(model_id)}, дилеров {len(dealers)}, "
              f"клиентов {len(clients)}, машин {len(cars)}, сделок {len(deals)}")


async def main():
    try:
        await seed()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())


