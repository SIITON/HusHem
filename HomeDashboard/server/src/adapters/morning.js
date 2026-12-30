import { request } from './http.js'
import { stationDepartures, normalizeWeather, slForecastMinutes } from '../../../shared/morning.js'
const sl = 'https://transport.integration.sl.se/v1/sites'
export function morning(get = request) {
  return {
    async sites(_, signal) {
      const sites = await get(sl + '?expand=true', { signal, max: 16000000, timeout: 15000 })
      if (!Array.isArray(sites)) throw Error('sites')
      return sites
        .filter((s) => Number.isSafeInteger(s?.id) && typeof s.name === 'string')
        .map((s) => ({ id: s.id, name: s.name.slice(0, 100) }))
    },
    async commute(site, signal) {
      return stationDepartures(
        await get(sl + '/' + site + '/departures?forecast=' + slForecastMinutes, {
          signal,
          max: 1500000,
          timeout: 8000,
        }),
      )
    },
    async weather(s, signal) {
      const url =
        'https://api.open-meteo.com/v1/forecast?latitude=' +
        s.lat +
        '&longitude=' +
        s.lon +
        '&hourly=temperature_2m,precipitation_probability,precipitation,wind_speed_10m&wind_speed_unit=ms&timeformat=unixtime&timezone=Europe%2FStockholm&forecast_days=2'
      return normalizeWeather(await get(url, { signal, max: 80000, timeout: 8000 }))
    },
  }
}
