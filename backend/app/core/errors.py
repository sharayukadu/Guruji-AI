"""Uniform error envelope: {"error": {"code", "message", "request_id", "details?"}}."""
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("guruji.errors")


class AppError(Exception):
    def __init__(self, status_code: int, code: str, message: str, details: dict | list | None = None):
        self.status_code, self.code, self.message, self.details = status_code, code, message, details


def bad_request(msg, code="bad_request", details=None): return AppError(400, code, msg, details)
def unauthorized(msg="Authentication required.", code="unauthorized"): return AppError(401, code, msg)
def forbidden(msg="You do not have access to this.", code="forbidden"): return AppError(403, code, msg)
def not_found(msg="Not found.", code="not_found"): return AppError(404, code, msg)
def conflict(msg, code="conflict", details=None): return AppError(409, code, msg, details)
def too_many(msg="Too many requests. Please slow down.", code="rate_limited"): return AppError(429, code, msg)
def unavailable(msg="The AI service is temporarily unavailable. Please try again.", code="ai_unavailable"):
    return AppError(503, code, msg)


def _body(request: Request, code: str, message: str, details=None) -> dict:
    err = {"code": code, "message": message, "request_id": getattr(request.state, "request_id", None)}
    if details is not None:
        err["details"] = details
    return {"error": err}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(request: Request, exc: AppError):
        return JSONResponse(_body(request, exc.code, exc.message, exc.details), status_code=exc.status_code)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(request: Request, exc: StarletteHTTPException):
        return JSONResponse(_body(request, "http_error", str(exc.detail)), status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, exc: RequestValidationError):
        fields = [
            {"field": ".".join(str(p) for p in e["loc"] if p != "body"), "message": e["msg"].removeprefix("Value error, ")}
            for e in exc.errors()
        ]
        first = fields[0]["message"] if fields else "Invalid request."
        return JSONResponse(_body(request, "validation_error", first, fields), status_code=422)

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception):
        logger.exception("Unhandled error request_id=%s", getattr(request.state, "request_id", None))
        return JSONResponse(_body(request, "internal_error", "Something went wrong on our side."), status_code=500)
