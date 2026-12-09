from fastapi.params import Depends
import pandas as pd
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.ml_model import price_model
from fastapi import APIRouter, HTTPException

from app.models import Models, Marks
from routers.autos_router import require_dealer
from app.schemas import PriceEstimateOut, PriceEstimateIn
from sqlalchemy import select

router = APIRouter(prefix='/ml', tags=['ml'], dependencies=[Depends(require_dealer)])

@router.post('/estimate_price')
async def estimate_price(data: PriceEstimateIn, db: AsyncSession = Depends(get_db)):
    stmt = select(Models).options(selectinload(Models.mark)).where(Models.id_model == data.id_model)
    res = await db.execute(stmt)
    model_row = res.scalar_one_or_none()
    if model_row is None:
        raise HTTPException(status_code=404, detail='model not found')
    mark = model_row.mark.name_mark
    row = pd.DataFrame([
        {
            'mark': mark,
            'year_release': data.year_release,
            'mileage': data.mileage,
            'engine_capacity': data.engine_capacity,
            'engine_type': data.engine_type,
            'transmission': data.transmission,
            'drive_type': data.drive_type
        }
    ])
    res = price_model.predict(row)
    value = float(res[0])
    return PriceEstimateOut(estimated_price=value)