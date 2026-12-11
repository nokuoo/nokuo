export interface AiService {
  stream(prompt: string, onChunk: (text: string) => void): Promise<void>
}

export class MockAiService implements AiService {
  async stream(prompt: string, onChunk: (text: string) => void): Promise<void> {
    const response = `[AI Generated Response for: "${prompt}"]\n\nHere is a simulated streaming response from the AI. It can help you rewrite text, summarize content, or generate new ideas.\n\n- Point 1: This is a mock service.\n- Point 2: It simulates typing speed.\n- Point 3: It is integrated with Tiptap.`
    
    const chunks = response.split('')
    for (const chunk of chunks) {
      await new Promise(resolve => setTimeout(resolve, 20)) // Simulate 20ms per char
      onChunk(chunk)
    }
  }
}

export const aiService = new MockAiService()
