/**
 * gemini.js — Google Gemini API client (bring-your-own-key).
 * The user's key is kept only in this browser's localStorage and sent
 * directly to Google; it is never built into the app or sent elsewhere.
 */
import { useEffect, useState } from 'react'

const BASE      = 'https://generativelanguage.googleapis.com/v1beta'
const KEY_LS    = 'gemini_api_key'
const MODEL_LS  = 'gemini_model'
const EVT       = 'gemini-key-change'

export const getGeminiKey   = () => localStorage.getItem(KEY_LS)   || ''
export const getGeminiModel = () => localStorage.getItem(MODEL_LS) || ''

async function geminiError(res) {
  let msg = res.statusText
  try { msg = (await res.json())?.error?.message || msg } catch { /* not JSON */ }
  if (res.status === 400 && /API key/i.test(msg)) return new Error('Gemini API key is not valid. Please check it and save again.')
  if (res.status === 403) return new Error(`Gemini API access denied: ${msg}`)
  if (res.status === 429) return new Error('Gemini usage limit reached. Please wait a moment and try again.')
  if (res.status === 404) return new Error(`Gemini model not found (${getGeminiModel()}). Please save your key again.`)
  return new Error(`Gemini API error ${res.status}: ${msg}`)
}

async function listModels(key) {
  const res = await fetch(`${BASE}/models?pageSize=1000`, { headers: { 'x-goog-api-key': key } })
  if (!res.ok) throw await geminiError(res)
  const { models = [] } = await res.json()
  return models
    .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
    .map(m => m.name)
}

// Prefer the free-tier Hydrogen model, then the newest stable Flash, then any Gemini model.
function pickDefaultModel(names) {
  const version = n => parseFloat((n.match(/gemini-([\d.]+)/) || [])[1] || '0')
  const byNewest = (a, b) => version(b) - version(a)
  return names.filter(n => /^models\/gemini-[\d.]+-hydrogen$/.test(n)).sort(byNewest)[0]
      || names.filter(n => /^models\/gemini-[\d.]+-flash$/.test(n)).sort(byNewest)[0]
      || names.filter(n => /^models\/gemini-/.test(n)).sort(byNewest)[0]
      || ''
}

/** Validates the key against Google, picks a model, and saves both. */
export async function saveGeminiKey(rawKey) {
  const key = rawKey.trim()
  if (!key) throw new Error('Please enter a Gemini API key.')
  const model = pickDefaultModel(await listModels(key))
  if (!model) throw new Error('No Gemini text model is available for this key.')
  localStorage.setItem(KEY_LS, key)
  localStorage.setItem(MODEL_LS, model)
  window.dispatchEvent(new Event(EVT))
  return model
}

export function clearGeminiKey() {
  localStorage.removeItem(KEY_LS)
  localStorage.removeItem(MODEL_LS)
  window.dispatchEvent(new Event(EVT))
}

/** React hook: returns { key, model } and re-renders when the key changes. */
export function useGeminiKey() {
  const read = () => ({ key: getGeminiKey(), model: getGeminiModel() })
  const [state, setState] = useState(read)
  useEffect(() => {
    const update = () => setState(read())
    window.addEventListener(EVT, update)
    window.addEventListener('storage', update)
    return () => {
      window.removeEventListener(EVT, update)
      window.removeEventListener('storage', update)
    }
  }, [])
  return state
}

/**
 * Calls Gemini generateContent.
 * @param {object}   opts
 * @param {string}   [opts.system]   system instruction
 * @param {Array}    opts.messages   [{ role: 'user'|'assistant', content }]
 * @param {number}   [opts.temperature]
 * @param {number}   [opts.maxTokens]
 * @param {AbortSignal} [opts.signal]
 */
export async function geminiGenerate({ system, messages, temperature = 0.75, maxTokens = 8192, signal }) {
  const key   = getGeminiKey()
  const model = getGeminiModel()
  if (!key || !model) throw new Error('Please add your Gemini API key first.')

  const body = {
    contents: messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    generationConfig: { temperature, maxOutputTokens: maxTokens },
  }
  if (system) body.systemInstruction = { parts: [{ text: system }] }

  const res = await fetch(`${BASE}/${model}:generateContent`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw await geminiError(res)

  const data = await res.json()
  const cand = data.candidates?.[0]
  const text = (cand?.content?.parts || [])
    .filter(p => p.text && !p.thought)
    .map(p => p.text)
    .join('')
    .trim()
  if (text) return text

  const reason = data.promptFeedback?.blockReason || cand?.finishReason
  console.error('Gemini empty response:', JSON.stringify(data))
  throw new Error(`AI returned an empty response${reason ? ` (${reason})` : ''}. Please try again.`)
}
