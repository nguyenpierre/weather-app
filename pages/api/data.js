const getWeatherDescription = (code) => {
  const weatherMap = {
    0: { description: "Clear sky", icon: "01d" },
    1: { description: "Mainly clear", icon: "02d" },
    2: { description: "Partly cloudy", icon: "02d" },
    3: { description: "Overcast", icon: "04d" },
    45: { description: "Foggy", icon: "50d" },
    48: { description: "Foggy", icon: "50d" },
    51: { description: "Light drizzle", icon: "09d" },
    53: { description: "Moderate drizzle", icon: "09d" },
    55: { description: "Dense drizzle", icon: "09d" },
    61: { description: "Slight rain", icon: "10d" },
    63: { description: "Moderate rain", icon: "10d" },
    65: { description: "Heavy rain", icon: "10d" },
    71: { description: "Slight snow", icon: "13d" },
    73: { description: "Moderate snow", icon: "13d" },
    75: { description: "Heavy snow", icon: "13d" },
    77: { description: "Snow grains", icon: "13d" },
    80: { description: "Slight rain showers", icon: "09d" },
    81: { description: "Moderate rain showers", icon: "09d" },
    82: { description: "Violent rain showers", icon: "09d" },
    85: { description: "Slight snow showers", icon: "13d" },
    86: { description: "Heavy snow showers", icon: "13d" },
    95: { description: "Thunderstorm", icon: "11d" },
    96: { description: "Thunderstorm with slight hail", icon: "11d" },
    99: { description: "Thunderstorm with heavy hail", icon: "11d" },
  };
  return weatherMap[code] || { description: "Unknown", icon: "01d" };
};

const isoToUnix = (isoString) => {
  return Math.floor(new Date(isoString).getTime() / 1000);
};

export default async function handler(req, res) {
  try {

    const configResponse = await fetch(
      process.env.NODE_ENV === "development"
        ? "http://localhost:3000/config.json"
        : `${req.headers["x-forwarded-proto"] || "http"}://${req.headers.host}/config.json`
    );
    const config = await configResponse.json();
    const { latitude, longitude, city, country } = config;

    const openMeteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true&hourly=relativehumidity_2m&timezone=auto`;

    const getWeatherData = await fetch(openMeteoUrl);
    const openMeteoData = await getWeatherData.json();

    if (!openMeteoData.current_weather) {
      res.status(400).json({ message: "Failed to fetch weather data" });
      return;
    }

    const current = openMeteoData.current_weather;
    const weatherInfo = getWeatherDescription(current.weathercode);

    let humidity = null;
    if (openMeteoData.hourly?.time && openMeteoData.hourly?.relativehumidity_2m) {

      const currentHour = `${current.time.slice(0, 13)}:00`;
      const idx = openMeteoData.hourly.time.indexOf(currentHour);
      if (idx !== -1) {
        humidity = openMeteoData.hourly.relativehumidity_2m[idx];
      }
    }


    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const year = now.getFullYear();


    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&daily=sunrise,sunset&timezone=auto&start_date=${year}-${month}-${day}&end_date=${year}-${month}-${day}`;

    const forecastResponse = await fetch(forecastUrl);
    const forecastData = await forecastResponse.json();

    const sunrise = forecastData.daily?.sunrise?.[0];
    const sunset = forecastData.daily?.sunset?.[0];


    const transformedData = {
      name: city,
      sys: {
        country: country,
        sunrise: sunrise ? isoToUnix(sunrise) : 0,
        sunset: sunset ? isoToUnix(sunset) : 0,
      },
      weather: [
        {
          description: weatherInfo.description,
          icon: weatherInfo.icon,
        },
      ],
      main: {
        temp: current.temperature,
        feels_like: current.temperature, 
        humidity: humidity ?? null,
      },
      wind: {
        speed: (current.windspeed / 3.6).toFixed(2), 
        deg: current.winddirection,
      },
      visibility: 10000, 
      timezone: openMeteoData.utc_offset_seconds || 0,
      dt: isoToUnix(current.time),
    };

    res.status(200).json(transformedData);
  } catch (error) {
    console.error("API Error:", error);
    res.status(500).json({ message: "Failed to fetch weather data" });
  }
}
