// Shared by browser and server. Edit cities here (code, name, region, lat, lng, size of square map in km).
(function (g) {
  const CITIES = {
    AU: [
      { code: 'SY', name: 'Sydney', region: 'New South Wales', lat: -33.8688, lng: 151.2093, km: 20 },
      { code: 'MB', name: 'Melbourne', region: 'Victoria', lat: -37.8136, lng: 144.9631, km: 20 },
      { code: 'GC', name: 'Gold Coast', region: 'Queensland', lat: -28.0167, lng: 153.4000, km: 20 },
      { code: 'BR', name: 'Brisbane', region: 'Queensland', lat: -27.4698, lng: 153.0251, km: 20 },
      { code: 'NC', name: 'Newcastle', region: 'New South Wales', lat: -32.9283, lng: 151.7817, km: 20 },
      { code: 'AD', name: 'Adelaide', region: 'South Australia', lat: -34.9285, lng: 138.6007, km: 20 },
      { code: 'PT', name: 'Perth', region: 'Western Australia', lat: -31.9505, lng: 115.8605, km: 20 },
    ],
    UK: [
      { code: 'LN', name: 'London', region: 'England', lat: 51.5074, lng: -0.1278, km: 30 },
      { code: 'BG', name: 'Birmingham', region: 'England', lat: 52.4862, lng: -1.8904, km: 20 },
      { code: 'MN', name: 'Manchester', region: 'England', lat: 53.4808, lng: -2.2426, km: 20 },
      { code: 'LV', name: 'Liverpool', region: 'England', lat: 53.4084, lng: -2.9916, km: 20 },
      { code: 'LE', name: 'Leeds', region: 'England', lat: 53.8008, lng: -1.5491, km: 20 },
      { code: 'GL', name: 'Glasgow', region: 'Scotland', lat: 55.8642, lng: -4.2518, km: 20 },
      { code: 'BS', name: 'Bristol', region: 'England', lat: 51.4545, lng: -2.5879, km: 20 },
    ],
    US: [
      { code: 'NY', name: 'New York City', region: 'New York', lat: 40.7128, lng: -74.0060, km: 50 },
      { code: 'LA', name: 'Los Angeles', region: 'California', lat: 34.0522, lng: -118.2437, km: 50 },
      { code: 'CH', name: 'Chicago', region: 'Illinois', lat: 41.8781, lng: -87.6298, km: 40 },
      { code: 'HU', name: 'Houston', region: 'Texas', lat: 29.7604, lng: -95.3698, km: 40 },
      { code: 'PH', name: 'Phoenix', region: 'Arizona', lat: 33.4484, lng: -112.0740, km: 40 },
      { code: 'PL', name: 'Philadelphia', region: 'Pennsylvania', lat: 39.9526, lng: -75.1652, km: 30 },
      { code: 'SA', name: 'San Antonio', region: 'Texas', lat: 29.4241, lng: -98.4936, km: 30 },
    ],
  };
  const COUNTRIES = { AU: 'Australia', UK: 'United Kingdom', US: 'United States' };
  const CATS = ['love', 'food', 'home', 'ride', 'services'];
  const TABS = 40;      // 10 per side of the square map
  const ROOM_MAX = 50;  // max active users per room (P2P mesh limit)
  const out = { CITIES, COUNTRIES, CATS, TABS, ROOM_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = out; else g.S111 = out;
})(this);
