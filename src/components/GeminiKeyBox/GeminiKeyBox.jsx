import { useState } from 'react'
import { KeyRound, Loader } from 'lucide-react'
import { saveGeminiKey, clearGeminiKey, useGeminiKey } from '../../services/gemini'

const TXT = {
  mm: {
    title: 'Gemini API Key ထည့်ပါ',
    hint: 'AI ဟောကိန်းအတွက် သင့်ကိုယ်ပိုင် Gemini API key လိုအပ်ပါသည်။ Key ကို ဤ browser တွင်သာ သိမ်းထားပြီး Google သို့သာ တိုက်ရိုက်ပို့ပါသည်။',
    get: 'Google AI Studio တွင် အခမဲ့ key ယူရန်',
    save: 'သိမ်းမည်',
    change: 'ပြောင်းမည်',
    remove: 'ဖျက်မည်',
    using: 'Gemini အသုံးပြုနေသည်',
  },
  en: {
    title: 'Add your Gemini API key',
    hint: 'AI readings need your own Gemini API key. It is stored only in this browser and sent directly to Google.',
    get: 'Get a free key at Google AI Studio',
    save: 'Save',
    change: 'Change',
    remove: 'Remove',
    using: 'Using Gemini',
  },
}

export default function GeminiKeyBox({ lang = 'mm' }) {
  const s = TXT[lang] || TXT.en
  const { key, model } = useGeminiKey()
  const [editing, setEditing] = useState(false)
  const [value, setValue]     = useState('')
  const [busy, setBusy]       = useState(false)
  const [error, setError]     = useState('')

  async function save(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      await saveGeminiKey(value)
      setValue(''); setEditing(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (key && !editing) {
    return (
      <div className="gemini-key-status">
        <KeyRound size={14} />
        <span>{s.using} · {model.replace(/^models\//, '')}</span>
        <button type="button" className="link-btn" onClick={() => setEditing(true)}>{s.change}</button>
        <button type="button" className="link-btn" onClick={clearGeminiKey}>{s.remove}</button>
      </div>
    )
  }

  return (
    <form className="gemini-key-box" onSubmit={save}>
      <div className="gemini-key-title"><KeyRound size={16} /> {s.title}</div>
      <p className="gemini-key-hint">{s.hint}</p>
      <div className="chat-input-row">
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="AIza..."
          value={value}
          onChange={e => setValue(e.target.value)}
          disabled={busy}
        />
        <button type="submit" className="btn-primary" disabled={busy || !value.trim()}>
          {busy ? <Loader size={14} className="spin" /> : s.save}
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
      <a className="gemini-key-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">{s.get} ↗</a>
    </form>
  )
}
