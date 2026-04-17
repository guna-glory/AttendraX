from __future__ import annotations

from pydantic import BaseModel


class Settings(BaseModel):
    # NOTE: For Phase 4 we keep this simple and harden later.
    # You should override JWT_SECRET in production.
    jwt_secret: str = "CHANGE_ME_DEV_ONLY"
    jwt_algorithm: str = "HS256"
    access_token_exp_minutes: int = 8 * 60  # 8 hours


settings = Settings()
