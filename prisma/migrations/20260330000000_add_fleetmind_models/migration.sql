-- FleetMind: RAG copilot for fleet managers
-- Adds pgvector extension, document chunks, and chat persistence

-- Enable pgvector extension (requires postgresql-17-pgvector in Docker image)
CREATE EXTENSION IF NOT EXISTS vector;

-- FleetMind: Add org-level config fields
ALTER TABLE "OrganizationConfig"
  ADD COLUMN "fleetmindEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "fleetmindWeights" JSONB;

-- FleetMind: Document chunks with vector embeddings for RAG
CREATE TABLE "document_chunks" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "sourceTable" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL DEFAULT 0,
    "content" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "embedding" vector(1536),
    "indexedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_chunks_pkey" PRIMARY KEY ("id")
);

-- Unique constraint for upsert operations
CREATE UNIQUE INDEX "document_chunks_organizationId_sourceTable_sourceId_chunkIndex_key"
    ON "document_chunks"("organizationId", "sourceTable", "sourceId", "chunkIndex");

-- Query indexes
CREATE INDEX "document_chunks_organizationId_idx"
    ON "document_chunks"("organizationId");
CREATE INDEX "document_chunks_organizationId_sourceTable_idx"
    ON "document_chunks"("organizationId", "sourceTable");

-- IVFFlat vector similarity index (cosine distance)
-- lists=100 is a good starting point; increase if chunk count exceeds 100K per org
CREATE INDEX "idx_document_chunks_embedding"
    ON "document_chunks" USING ivfflat ("embedding" vector_cosine_ops) WITH (lists = 100);

-- FleetMind: Chat conversations
CREATE TABLE "fleetmind_conversations" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT,
    "lastResponseId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fleetmind_conversations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "fleetmind_conversations_organizationId_userId_idx"
    ON "fleetmind_conversations"("organizationId", "userId");

-- FleetMind: Chat messages
CREATE TABLE "fleetmind_messages" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "conversationId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "confidence" TEXT,
    "citations" JSONB,
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fleetmind_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "fleetmind_messages_conversationId_createdAt_idx"
    ON "fleetmind_messages"("conversationId", "createdAt");

-- FK: messages → conversations (cascade delete)
ALTER TABLE "fleetmind_messages"
    ADD CONSTRAINT "fleetmind_messages_conversationId_fkey"
    FOREIGN KEY ("conversationId")
    REFERENCES "fleetmind_conversations"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
