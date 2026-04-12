import { useState, useRef, useEffect, useCallback } from 'react';
import { fleetmindApi, type FleetMindMessage, type ChatResponse } from '../../api/fleetmind';

function ConfidenceIndicator({ level }: { level: 'high' | 'medium' | 'low' }) {
    const colors = { high: 'bg-green-500', medium: 'bg-yellow-500', low: 'bg-red-500' };
    const labels = { high: 'Alta', medium: 'Media', low: 'Baja' };
    return (
        <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full text-white ${colors[level]}`}>
            {labels[level]}
        </span>
    );
}

function SourceCitation({ source, snippet }: { source: string; snippet: string }) {
    return (
        <div className="text-xs bg-gray-50 border border-gray-200 rounded p-2 mt-1">
            <span className="font-medium text-gray-600">{source}</span>
            <p className="text-gray-500 mt-0.5">{snippet}</p>
        </div>
    );
}

function ChatMessageBubble({ message }: { message: FleetMindMessage }) {
    const isUser = message.role === 'user';
    return (
        <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-3`}>
            <div className={`max-w-[80%] rounded-lg px-4 py-3 ${isUser ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-gray-800'}`}>
                <p className="whitespace-pre-wrap text-sm">{message.content}</p>
                {message.confidence && !isUser && (
                    <div className="mt-2 flex items-center gap-2">
                        <ConfidenceIndicator level={message.confidence} />
                        {message.tokensUsed && <span className="text-xs text-gray-400">{message.tokensUsed} tokens</span>}
                    </div>
                )}
                {message.citations && message.citations.length > 0 && (
                    <div className="mt-2 space-y-1">
                        {message.citations.map((c, i) => <SourceCitation key={i} source={c.source} snippet={c.snippet} />)}
                    </div>
                )}
            </div>
        </div>
    );
}

export function AlertScoreExplanation() {
    return null; // Placeholder — will be implemented when alert scoring is connected
}

export function FleetMindChat() {
    const [messages, setMessages] = useState<FleetMindMessage[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [conversationId, setConversationId] = useState<string | undefined>();
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const sendMessage = useCallback(async () => {
        const text = input.trim();
        if (!text || loading) return;

        const userMsg: FleetMindMessage = {
            id: crypto.randomUUID(),
            role: 'user',
            content: text,
            timestamp: new Date().toISOString()
        };

        setMessages(prev => [...prev, userMsg]);
        setInput('');
        setLoading(true);
        setError(null);

        try {
            const res: ChatResponse = await fleetmindApi.chat(text, conversationId);
            if (!conversationId) setConversationId(res.conversationId);

            const assistantMsg: FleetMindMessage = {
                id: res.messageId,
                role: 'assistant',
                content: res.content,
                confidence: res.confidence,
                citations: res.citations,
                tokensUsed: res.tokensUsed,
                timestamp: new Date().toISOString()
            };

            setMessages(prev => [...prev, assistantMsg]);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Error al comunicar con FleetMind';
            if (msg.includes('503') || msg.includes('Service Unavailable')) {
                setError('FleetMind no está habilitado. Configura ENABLE_FLEETMIND=true y OPENAI_API_KEY en el servidor.');
            } else {
                setError(msg);
            }
        } finally {
            setLoading(false);
        }
    }, [input, loading, conversationId]);

    return (
        <div className="flex flex-col h-[600px] bg-gray-50 rounded-lg border border-gray-200">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b bg-white rounded-t-lg">
                <div>
                    <h3 className="font-semibold text-gray-800">FleetMind AI</h3>
                    <p className="text-xs text-gray-500">Análisis inteligente de flota con RAG + GPT-4o</p>
                </div>
                {conversationId && (
                    <button
                        onClick={() => { setMessages([]); setConversationId(undefined); }}
                        className="text-xs text-gray-400 hover:text-gray-600"
                    >
                        Nueva conversación
                    </button>
                )}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4">
                {messages.length === 0 && (
                    <div className="text-center text-gray-400 mt-20">
                        <p className="text-lg">Pregunta sobre tu flota</p>
                        <p className="text-sm mt-2">Ejemplos: "¿Qué vehículo tiene más incidencias?", "Analiza la estabilidad del 11.11", "¿Cuántas violaciones de velocidad hubo esta semana?"</p>
                    </div>
                )}
                {messages.map(msg => <ChatMessageBubble key={msg.id} message={msg} />)}
                {loading && (
                    <div className="flex justify-start mb-3">
                        <div className="bg-white border border-gray-200 rounded-lg px-4 py-3">
                            <div className="flex gap-1">
                                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                            </div>
                        </div>
                    </div>
                )}
                {error && (
                    <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="border-t bg-white rounded-b-lg p-3">
                <div className="flex gap-2">
                    <input
                        type="text"
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                        placeholder="Escribe tu pregunta..."
                        className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={loading}
                    />
                    <button
                        onClick={sendMessage}
                        disabled={loading || !input.trim()}
                        className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        Enviar
                    </button>
                </div>
            </div>
        </div>
    );
}

export { ChatMessageBubble, SourceCitation, ConfidenceIndicator };
