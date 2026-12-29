from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Column,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import declarative_base, deferred

Base = declarative_base()


class User(Base):
    __tablename__ = "sp_users"
    id = Column(Integer, primary_key=True)
    space = Column(String, nullable=False, index=True, default="public")
    email = Column(String, unique=True, nullable=False)
    name = Column(String, nullable=False)
    area = Column(String, nullable=False)
    password = Column(String)
    role = Column(String, nullable=False)
    active = Column(Boolean, default=True, nullable=False)
    approved = Column(Boolean, default=False, nullable=False)
    __table_args__ = (
        CheckConstraint("role in ('donor','receiver','volunteer','admin')"),
    )


class Access(Base):
    __tablename__ = "sp_access"
    digest = Column(String, primary_key=True)
    uid = Column(ForeignKey("sp_users.id"), nullable=False, index=True)
    expires = Column(Integer, index=True, nullable=False)
    purpose = Column(String, nullable=False, default="session")


class Donation(Base):
    __tablename__ = "sp_donations"
    id = Column(Integer, primary_key=True)
    space = Column(String, nullable=False)
    donor = Column(ForeignKey("sp_users.id"), nullable=False, index=True)
    receiver = Column(ForeignKey("sp_users.id"), index=True)
    volunteer = Column(ForeignKey("sp_users.id"), index=True)
    client = Column(String, nullable=False)
    food = Column(String, nullable=False)
    servings = Column(Integer, nullable=False)
    area = Column(String, nullable=False)
    pickup = Column(String, nullable=False)
    allergens = Column(String, nullable=False)
    deadline = Column(Integer, nullable=False)
    prepared = Column(Integer, nullable=False)
    status = Column(String, nullable=False)
    checks = Column(JSON, nullable=False)
    events = Column(JSON, nullable=False)
    photo = deferred(Column(LargeBinary, nullable=False))
    __table_args__ = (
        UniqueConstraint("donor", "client"),
        CheckConstraint("servings>0 AND servings<=1000"),
        CheckConstraint(
            "status in ('Available','Claimed','Assigned','Collected','Delivered','Cancelled','Removed')"
        ),
        Index("sp_discovery", "space", "status", "deadline"),
    )
