import hmac
import logging
import os
from typing import List, Optional

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from predictor import DemandPredictor

logger = logging.getLogger(__name__)

app = FastAPI(title="FieldIQ AI Service")
predictor = DemandPredictor()


class HistoricalItem(BaseModel):
    date: str
    bookings: int


class PredictionRequest(BaseModel):
    historical_data: List[HistoricalItem] = Field(..., max_length=365)


def verify_ai_token(x_ai_token: Optional[str]) -> None:
    expected_token = os.getenv("AI_SERVICE_TOKEN")
    if not expected_token:
        raise HTTPException(
            status_code=503,
            detail="AI service authentication is not configured",
        )
    if not x_ai_token or not hmac.compare_digest(x_ai_token, expected_token):
        raise HTTPException(status_code=401, detail="Invalid AI token")


@app.get("/")
def read_root():
    return {"message": "FieldIQ AI Service is running"}


@app.post("/predict")
def get_prediction(
    request: PredictionRequest,
    x_ai_token: Optional[str] = Header(default=None, alias="x-ai-token"),
):
    verify_ai_token(x_ai_token)
    try:
        data = [
            item.model_dump() if hasattr(item, "model_dump") else item.dict()
            for item in request.historical_data
        ]
        result = predictor.predict(data)
        return result
    except HTTPException:
        raise
    except Exception:
        logger.exception("Error while generating demand prediction")
        raise HTTPException(status_code=500, detail="Internal prediction error")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
