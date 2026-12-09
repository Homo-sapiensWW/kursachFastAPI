import joblib
from pathlib import Path

model_path = Path(__file__).resolve().parent.parent / 'ml' / 'model.joblib'

price_model = joblib.load(model_path)