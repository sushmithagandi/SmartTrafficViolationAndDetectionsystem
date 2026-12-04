"""API routers."""
from app.routes.analytics import router as analytics_router
from app.routes.auth import router as auth_router
from app.routes.cameras import router as cameras_router
from app.routes.health import router as health_router
from app.routes.vehicles import router as vehicles_router
from app.routes.videos import router as videos_router
from app.routes.violations import router as violations_router

__all__ = [
    "analytics_router",
    "auth_router",
    "cameras_router",
    "health_router",
    "vehicles_router",
    "videos_router",
    "violations_router",
]
