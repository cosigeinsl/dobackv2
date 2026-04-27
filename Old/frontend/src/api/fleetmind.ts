import { apiClient } from '../config/api';

export interface FleetMindMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    confidence?: 'high' | 'medium' | 'low';
    citations?: { source: string; snippet: string }[];
    tokensUsed?: number;
    timestamp: string;
}

export interface FleetMindConversation {
    id: string;
    title?: string;
    messages: FleetMindMessage[];
    createdAt: string;
}

export interface ChatResponse {
    conversationId: string;
    messageId: string;
    content: string;
    confidence: 'high' | 'medium' | 'low';
    citations: { source: string; snippet: string }[];
    tokensUsed: number;
}

export const fleetmindApi = {
    async chat(message: string, conversationId?: string): Promise<ChatResponse> {
        const res = await apiClient.post('/api/fleetmind/chat', {
            message,
            conversationId
        });
        return res.data.data ?? res.data;
    },

    async getConversations(): Promise<FleetMindConversation[]> {
        const res = await apiClient.get('/api/fleetmind/conversations');
        return res.data.data ?? res.data ?? [];
    },

    async getConversation(id: string): Promise<FleetMindConversation> {
        const res = await apiClient.get(`/api/fleetmind/conversations/${id}`);
        return res.data.data ?? res.data;
    },

    async deleteConversation(id: string): Promise<void> {
        await apiClient.delete(`/api/fleetmind/conversations/${id}`);
    }
};
