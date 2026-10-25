# app/models/document.py

import uuid
from pgvector.sqlalchemy import Vector
from datetime import datetime
from sqlalchemy import Column, String, Text, DateTime, JSON, func
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import declarative_base

Base = declarative_base()

class Document(Base):
    __tablename__ = "documents"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title = Column(String, nullable=False)
    source_url = Column(String, nullable=True)
    ingestion_ts = Column(DateTime(timezone=True), server_default=func.now())
    raw_text = Column(Text, nullable=False)
    extra_metadata = Column(JSONB, nullable=True)
    # pgvector embedding column
    embedding = Column(Vector(384), nullable=True)
