from sklearn.ensemble import RandomForestRegressor
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.impute import SimpleImputer
import joblib
data = pd.read_csv('cars_for_api (1).csv')
y = data.price
X = data.drop(['price'], axis=1)

X_train, X_valid, y_train, y_valid = train_test_split(X, y, random_state=0)
cat_cols = ["mark", "engine_type", "transmission", "drive_type"]
num_cols = ["year_release", "mileage", "engine_capacity"]

preprocessor = ColumnTransformer(transformers=[
    ('num', SimpleImputer(strategy='constant'), num_cols),
    ('cat', Pipeline(steps=[
        ('imputer', SimpleImputer(strategy='most_frequent')),
        ('one_hot', OneHotEncoder(handle_unknown='ignore'))
    ]), cat_cols)
])

my_pipeline = Pipeline(steps=[
    ('preprocessor', preprocessor),
    ('model', RandomForestRegressor(n_estimators=100, random_state=0))
])

my_pipeline.fit(X_train, y_train)

joblib.dump(my_pipeline, 'model.joblib')