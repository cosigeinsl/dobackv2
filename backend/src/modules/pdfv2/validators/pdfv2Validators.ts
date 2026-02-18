import zlib from 'zlib';

function decodeHexLiterals(content: string): string {
    const matches = content.match(/<([0-9A-Fa-f]{2,})>/g) || [];
    const decoded = matches.map((m) => {
        const hex = m.slice(1, -1);
        try {
            return Buffer.from(hex, 'hex').toString('latin1');
        } catch {
            return '';
        }
    });
    return decoded.join('\n');
}

function extractTextLikeSegments(raw: string): string {
    const literal = raw.match(/\((?:\\.|[^\\)])*\)/g) || [];
    const textOps = raw.match(/\[(.*?)\]\s*TJ|\((?:\\.|[^\\)])*\)\s*Tj/g) || [];

    return [...literal, ...textOps]
        .join('\n')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t');
}

export function extractPdfCorpus(pdfBuffer: Buffer): string {
    const content = pdfBuffer.toString('latin1');
    const parts: string[] = [content];

    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match: RegExpExecArray | null;
    while ((match = streamRegex.exec(content)) !== null) {
        const raw = Buffer.from(match[1] || '', 'latin1');
        try {
            parts.push(zlib.inflateSync(raw).toString('latin1'));
        } catch {
            parts.push(raw.toString('latin1'));
        }
    }

    const merged = `${parts.join('\n')}\n${decodeHexLiterals(parts.join('\n'))}`;
    const textLike = extractTextLikeSegments(merged);

    return `${merged}\n${textLike}`;
}

export function validateNoCorruptChars(corpus: string): boolean {
    const textOnly = extractTextLikeSegments(corpus);
    return !/[�ÂÃ]/.test(textOnly);
}

export function countPages(pdfBuffer: Buffer): number {
    const corpus = pdfBuffer.toString('latin1');
    return (corpus.match(/\/Type\s*\/Page\b/g) || []).length;
}

export function hasNonEmptySignals(corpus: string): boolean {
    return corpus.length > 120 && /SECTION_|PDFV2_/.test(corpus);
}
