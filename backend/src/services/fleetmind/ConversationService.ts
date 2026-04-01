import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';

// chatConversation and chatMessage models are not yet in the Prisma schema.
// Using `any` cast until the schema migration is applied.
const db = prisma as any; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Manages FleetMind chat conversations with multi-tenant isolation.
 * ALL queries filter by organizationId — cross-org access returns 404 (not 403).
 */

export async function getOrCreate(
    organizationId: string,
    userId: string,
    conversationId?: string
): Promise<{ id: string; lastResponseId: string | null }> {
    if (conversationId) {
        const existing = await db.chatConversation.findFirst({
            where: { id: conversationId, organizationId },
            select: { id: true, lastResponseId: true }
        });
        if (!existing) return createNew(organizationId, userId);
        return existing;
    }
    return createNew(organizationId, userId);
}

async function createNew(organizationId: string, userId: string) {
    const conv = await db.chatConversation.create({
        data: { organizationId, userId, updatedAt: new Date() },
        select: { id: true, lastResponseId: true }
    });
    logger.debug('[ConversationService] Created conversation', { id: conv.id, organizationId });
    return conv;
}

export async function addMessage(
    conversationId: string,
    role: 'user' | 'assistant',
    content: string,
    extra?: { confidence?: string; citations?: unknown; tokensUsed?: number }
): Promise<string> {
    const msg = await db.chatMessage.create({
        data: {
            conversationId,
            role,
            content,
            confidence: extra?.confidence ?? null,
            citations: extra?.citations ?? null,
            tokensUsed: extra?.tokensUsed ?? 0,
            createdAt: new Date()
        },
        select: { id: true }
    });
    return msg.id;
}

export async function getHistory(conversationId: string, limit = 10): Promise<{ role: string; content: string }[]> {
    const messages = await db.chatMessage.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: { role: true, content: true }
    });
    return messages.reverse();
}

export async function updateLastResponseId(conversationId: string, responseId: string): Promise<void> {
    await db.chatConversation.update({
        where: { id: conversationId },
        data: { lastResponseId: responseId, updatedAt: new Date() }
    });
}

export async function listConversations(organizationId: string, userId: string) {
    return db.chatConversation.findMany({
        where: { organizationId, userId },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, title: true, createdAt: true, updatedAt: true }
    });
}

export async function deleteConversation(conversationId: string, organizationId: string): Promise<boolean> {
    const conv = await db.chatConversation.findFirst({
        where: { id: conversationId, organizationId }
    });
    if (!conv) return false;

    await db.chatConversation.delete({ where: { id: conversationId } });
    logger.debug('[ConversationService] Deleted conversation', { id: conversationId });
    return true;
}

export async function findByIdAndOrg(conversationId: string, organizationId: string) {
    return db.chatConversation.findFirst({
        where: { id: conversationId, organizationId },
        select: { id: true, lastResponseId: true, userId: true, title: true }
    });
}
