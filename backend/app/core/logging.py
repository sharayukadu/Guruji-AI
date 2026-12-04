import logging
import uuid

from fastapi import FastAPI, Request


def setup_logging(level: str) -> None:
    logging.basicConfig(level=level.upper(), format="%(asctime)s %(levelname)s %(name)s %(message)s")


def install_request_id_middleware(app: FastAPI) -> None:
    log = logging.getLogger("guruji.access")

    @app.middleware("http")
    async def _mw(request: Request, call_next):
        rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        request.state.request_id = rid
        response = await call_next(request)
        response.headers["X-Request-ID"] = rid
        # Never log bodies, tokens or message content (children's data).
        log.info("%s %s -> %s rid=%s", request.method, request.url.path, response.status_code, rid)
        return response
