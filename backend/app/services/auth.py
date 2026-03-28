from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session
from slugify import slugify

from app.core.security import create_access_token, get_password_hash, verify_password
from app.db.models import Institution, Permission, Role, User
from app.schemas import RegisterRequest, TokenResponse, UserOut


DEFAULT_PERMISSIONS = {
    "view_analytics": "Read dashboard analytics and KPI endpoints.",
    "query_copilot": "Use the RAG copilot analytics assistant.",
    "manage_datasets": "Upload, ingest, and rebuild datasets.",
    "manage_models": "Retrain models and rebuild vector indexes.",
    "generate_reports": "Generate executive AI reports.",
    "manage_users": "Create and manage tenant users.",
}

ROLE_PERMISSIONS = {
    "admin": ["view_analytics", "query_copilot", "manage_datasets", "manage_models", "generate_reports", "manage_users"],
    "analyst": ["view_analytics", "query_copilot", "generate_reports"],
    "viewer": ["view_analytics"],
}


def serialize_user(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        name=user.full_name,
        email=user.email,
        role=user.role.name,
        institution_id=user.institution_id,
        institution=user.institution.name,
    )


def ensure_rbac_seed(db: Session) -> None:
    existing_permissions = {permission.code: permission for permission in db.scalars(select(Permission)).all()}
    for code, description in DEFAULT_PERMISSIONS.items():
        if code not in existing_permissions:
            permission = Permission(code=code, description=description)
            db.add(permission)
            existing_permissions[code] = permission
    db.flush()

    existing_roles = {
        role.name: role
        for role in db.execute(select(Role)).unique().scalars().all()
    }
    for role_name, permission_codes in ROLE_PERMISSIONS.items():
        role = existing_roles.get(role_name)
        if role is None:
            role = Role(name=role_name, description=f"{role_name.title()} role")
            db.add(role)
            existing_roles[role_name] = role
            db.flush()
        role.permissions = [existing_permissions[code] for code in permission_codes]
    db.commit()


def get_role(db: Session, name: str) -> Role:
    role = db.scalar(select(Role).where(Role.name == name))
    if role is None:
        raise ValueError(f"Role {name} is not configured.")
    return role


def ensure_default_tenant(db: Session, institution_name: str, admin_name: str, admin_email: str, admin_password: str) -> User:
    ensure_rbac_seed(db)
    institution = db.scalar(select(Institution).where(Institution.name == institution_name))
    if institution is None:
        institution = Institution(name=institution_name, slug=slugify(institution_name))
        db.add(institution)
        db.flush()

    admin = db.scalar(
        select(User).where(User.institution_id == institution.id, User.email == admin_email)
    )
    if admin is None:
        admin = User(
            institution_id=institution.id,
            role_id=get_role(db, "admin").id,
            full_name=admin_name,
            email=admin_email,
            password_hash=get_password_hash(admin_password),
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)
    return admin


def register_tenant(db: Session, payload: RegisterRequest) -> User:
    ensure_rbac_seed(db)
    institution = db.scalar(select(Institution).where(Institution.name == payload.institution_name))
    if institution is not None:
        raise ValueError("Institution already exists.")

    institution = Institution(name=payload.institution_name, slug=slugify(payload.institution_name))
    db.add(institution)
    db.flush()

    admin = User(
        institution_id=institution.id,
        role_id=get_role(db, "admin").id,
        full_name=payload.admin_name,
        email=payload.admin_email,
        password_hash=get_password_hash(payload.password),
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def authenticate_user(db: Session, email: str, password: str) -> User | None:
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(password, user.password_hash):
        return None
    return user


def build_token_response(user: User) -> TokenResponse:
    token = create_access_token(
        user.id,
        extra={
            "institution_id": user.institution_id,
            "role": user.role.name,
            "email": user.email,
        },
    )
    return TokenResponse(access_token=token, user=serialize_user(user))
