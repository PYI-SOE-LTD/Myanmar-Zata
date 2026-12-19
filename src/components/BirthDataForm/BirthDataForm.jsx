import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useZata } from '../../context/ZataContext'
import { t } from '../../services/i18n'
import { searchCity, getTzOffset } from '../../services/geocoder'
import { calculateZata, calculateWesternChart, calculateTransits, calculateSolarReturn, calculateProgressions } from '../../services/zataCalculator'
import { MapPin, Clock, Calendar, User, Search, Loader } from 'lucide-react'

export default function BirthDataForm() {
  const { state, dispatch } = useZata()
  const { lang } = state
  const navigate = useNavigate()

  const [form, setForm] = useState({ name: '', date: '', city: '' })
  const [time, setTime] = useState({ h: '', m: '', ap: 'AM' })
  const [cityResults, setCityResults] = useState([])
  const [selectedCity, setSelectedCity] = useState(null)
  const [searching, setSearching] = useState(false)
  const [calculating, setCalculating] = useState(false)
  const [error, setError] = useState('')
  const searchTimer = useRef(null)

  function handleInput(e) {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
    if (e.target.name === 'city') {
      setSelectedCity(null)
      clearTimeout(searchTimer.current)
      if (e.target.value.length >= 2) {
        setSearching(true)
        searchTimer.current = setTimeout(async () => {
          try {
            const results = await searchCity(e.target.value)
            setCityResults(results)
          } catch { setCityResults([]) }
          finally { setSearching(false) }
        }, 400)
      } else {
        setCityResults([])
        setSearching(false)
      }
    }
  }

  function selectCity(city) {
    setSelectedCity(city)
    setForm(f => ({ ...f, city: city.shortName }))
    setCityResults([])
  }

  function handleTime(e) {
    const { name, value } = e.target
    setTime(tm => ({ ...tm, [name]: name === 'ap' ? value : value.replace(/\D/g, '').slice(0, 2) }))
  }

  // 12-hour input → 24-hour "HH:mm", or null if invalid
  function to24h({ h, m, ap }) {
    const hh = parseInt(h, 10), mm = m === '' ? 0 : parseInt(m, 10)
    if (!(hh >= 1 && hh <= 12) || !(mm >= 0 && mm <= 59)) return null
    const h24 = (hh % 12) + (ap === 'PM' ? 12 : 0)
    return `${String(h24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!selectedCity) { setError('Please select a city from the list'); return }
    const time24 = to24h(time)
    if (!time24)       { setError(t(lang, 'form.timeInvalid')); return }
    setError('')
    setCalculating(true)
    try {
      const tzOffset = getTzOffset(selectedCity.lat, selectedCity.lon, form.date)
      const birthData = {
        name: form.name || 'Unknown',
        date: form.date,
        time: time24,
        city: selectedCity.displayName,
        lat: selectedCity.lat,
        lon: selectedCity.lon,
        tzOffset,
      }
      dispatch({ type: 'SET_BIRTH_DATA', payload: birthData })

      const chartData        = calculateZata(birthData)
      const westernData      = calculateWesternChart(birthData)
      const transitsData     = calculateTransits(westernData.positions)
      const solarReturnData  = calculateSolarReturn(birthData)
      const progressionsData = calculateProgressions(birthData)

      dispatch({ type: 'SET_CHART_DATA',    payload: chartData })
      dispatch({ type: 'SET_WESTERN_CHART', payload: westernData })
      dispatch({ type: 'SET_TRANSITS',      payload: transitsData })
      dispatch({ type: 'SET_SOLAR_RETURN',  payload: solarReturnData })
      dispatch({ type: 'SET_PROGRESSIONS',  payload: progressionsData })
      navigate('/chart')
    } catch (err) {
      setError('Calculation failed: ' + err.message)
    } finally {
      setCalculating(false)
    }
  }

  return (
    <form className="birth-form" onSubmit={handleSubmit} noValidate>
      <h2 className="form-title">{t(lang, 'form.title')}</h2>

      <div className="field-group">
        <label><User size={14} /> {t(lang, 'form.name')}</label>
        <input name="name" type="text" value={form.name}
          placeholder={t(lang, 'form.namePlaceholder')} onChange={handleInput} />
      </div>

      <div className="field-group">
        <label><Calendar size={14} /> {t(lang, 'form.date')}</label>
        <input name="date" type="date" value={form.date} onChange={handleInput} required />
      </div>

      <div className="field-group">
        <label><Clock size={14} /> {t(lang, 'form.time')}</label>
        <div className="time-inputs">
          <input name="h" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={2}
            placeholder={t(lang, 'form.hour')} aria-label={t(lang, 'form.hour')}
            value={time.h} onChange={handleTime} required />
          <span className="time-sep">:</span>
          <input name="m" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={2}
            placeholder={t(lang, 'form.minute')} aria-label={t(lang, 'form.minute')}
            value={time.m} onChange={handleTime}
            onBlur={() => time.m.length === 1 && setTime(tm => ({ ...tm, m: tm.m.padStart(2, '0') }))} />
          <div className="ampm-toggle" role="radiogroup">
            {['AM', 'PM'].map(ap => (
              <button key={ap} type="button" role="radio" aria-checked={time.ap === ap}
                className={time.ap === ap ? 'active' : ''}
                onClick={() => setTime(tm => ({ ...tm, ap }))}>
                {t(lang, `form.${ap.toLowerCase()}`)}
              </button>
            ))}
          </div>
        </div>
        <span className="field-note">{t(lang, 'form.timeNote')}</span>
      </div>

      <div className="field-group city-field">
        <label><MapPin size={14} /> {t(lang, 'form.city')}</label>
        <div className="city-input-wrap">
          <input name="city" type="text" value={form.city} autoComplete="off"
            placeholder={t(lang, 'form.cityPlaceholder')} onChange={handleInput} required />
          {searching && <Loader size={16} className="spin" />}
          {!searching && form.city.length >= 2 && !selectedCity && <Search size={16} />}
        </div>
        {cityResults.length > 0 && (
          <ul className="city-dropdown">
            {cityResults.map((c, i) => (
              <li key={i} onClick={() => selectCity(c)}>
                <MapPin size={12} /> {c.displayName}
              </li>
            ))}
          </ul>
        )}
        {!searching && form.city.length >= 2 && cityResults.length === 0 && !selectedCity && (
          <p className="city-no-results">{t(lang, 'form.noResults')}</p>
        )}
        {selectedCity && (
          <p className="city-selected">&#x2713; {selectedCity.lat.toFixed(2)}&deg;N, {selectedCity.lon.toFixed(2)}&deg;E</p>
        )}
      </div>

      {error && <p className="form-error">{error}</p>}

      <button type="submit" className="btn-primary" disabled={calculating}>
        {calculating ? '&#x27F3; Calculating...' : t(lang, 'form.submit')}
      </button>
    </form>
  )
}