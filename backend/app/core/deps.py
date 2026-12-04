"""Reusable FastAPI dependencies for authentication and authorisation."""
from collections.abc import Callable

from fastapi import Depends, HTTPException, Query, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import decode_access_token
from app.database import get_db
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.api_v1_prefix}/auth/token")
oauth2_scheme_optional = OAuth2PasswordBearer(
    tokenUrl=f"{settings.api_v1_prefix}/auth/token", auto_error=False
)

CREDENTIALS_EXCEPTION = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Could not validate credentials",
    headers={"WWW-Authenticate": "Bearer"},
)


def _user_from_token(token: str, db: Session) -> User:
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        raise CREDENTIALS_EXCEPTION
    try:
        user_id = int(payload["sub"])
    except (TypeError, ValueError) as exc:
        raise CREDENTIALS_EXCEPTION from exc
    user = db.get(User, user_id)
    if user is None:
        raise CREDENTIALS_EXCEPTION
    return user


def get_current_user(
    token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> User:
    return _user_from_token(token, db)


def get_optional_current_user(
    token: str | None = Depends(oauth2_scheme_optional), db: Session = Depends(get_db)
) -> User | None:
    if not token:
        return None
    return _user_from_token(token, db)


def authenticate_token(token: str, db: Session) -> User:
    """Public token resolver used by WebSocket and media endpoints."""
    if not token:
        raise CREDENTIALS_EXCEPTION
    return _user_from_token(token, db)


def get_current_user_media(
    request: Request,
    token: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> User:
    """Authenticate an <img>/<video> request.

    Browsers cannot attach an Authorization header to media elements, so a
    short-lived access token may be supplied as ``?token=``. A normal bearer
    header is also accepted (for Axios/blob requests).
    """
    raw_token = token
    if not raw_token:
        header = request.headers.get("authorization", "")
        if header.lower().startswith("bearer "):
            raw_token = header[7:].strip()
    if not raw_token:
        raise CREDENTIALS_EXCEPTION
    return _user_from_token(raw_token, db)


def require_roles(*allowed_roles: str) -> Callable:
    """Dependency factory: require_roles("admin", "reviewer")."""
    allowed = set(allowed_roles)

    def checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action",
            )
        return current_user

    return checker
