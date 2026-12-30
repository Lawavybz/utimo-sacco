from fastapi import APIRouter

from . import applications, products, requests
from .common import (
    ALLOWED_INFO_DOCUMENT_TYPES,
    ALLOWED_INFO_EXTENSIONS,
    INFO_UPLOAD_ROOT,
    MAX_INFO_FILE_BYTES,
    GuarantorInput,
    GuarantorResponseRequest,
    LoanApplicationCreateRequest,
    _generate_app_number,
    _require_member,
    _to_float,
)

router = APIRouter(prefix="/api/loans", tags=["Loans"])

router.include_router(products.router)
router.include_router(applications.router)
router.include_router(requests.router)

__all__ = [
    "router",
    "INFO_UPLOAD_ROOT",
    "MAX_INFO_FILE_BYTES",
    "ALLOWED_INFO_EXTENSIONS",
    "ALLOWED_INFO_DOCUMENT_TYPES",
    "GuarantorInput",
    "LoanApplicationCreateRequest",
    "GuarantorResponseRequest",
    "_to_float",
    "_require_member",
    "_generate_app_number",
]
