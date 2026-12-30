from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class GitHubUser(Base):
    __tablename__ = "github_users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    github_user_id = Column(String(128), unique=True, index=True, nullable=False)
    login = Column(String(255), nullable=True)
    name = Column(String(255), nullable=True)
    email = Column(String(255), nullable=True)
    avatar_url = Column(Text, nullable=True)
    encrypted_token = Column(Text, nullable=True)
    token_expires_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    sessions = relationship("UserSession", back_populates="user")


class OAuthState(Base):
    __tablename__ = "oauth_states"

    state = Column(String(255), primary_key=True)
    redirect_to = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    expires_at = Column(DateTime(timezone=True), nullable=True)
    used_at = Column(DateTime(timezone=True), nullable=True)
    used = Column(Boolean, default=False)


class UserSession(Base):
    __tablename__ = "user_sessions"

    id = Column(String(128), primary_key=True)
    user_id = Column(Integer, ForeignKey("github_users.id"), nullable=True)
    github_user_id = Column(String(128), index=True, nullable=False)
    encrypted_token = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    expires_at = Column(DateTime(timezone=True), nullable=True)
    revoked = Column(Boolean, default=False)

    user = relationship("GitHubUser", back_populates="sessions")


class PipelineRun(Base):
    __tablename__ = "pipeline_runs"

    id = Column(String(64), primary_key=True)
    session_id = Column(String(128), index=True, nullable=True)
    github_user_id = Column(String(128), index=True, nullable=True)
    idea = Column(Text, nullable=False)
    push_to_github = Column(Boolean, default=False)
    status = Column(String(32), default="running")
    repo_path = Column(Text, nullable=True)
    github_repo_url = Column(Text, nullable=True)
    rounds = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    finished_at = Column(DateTime(timezone=True), nullable=True)