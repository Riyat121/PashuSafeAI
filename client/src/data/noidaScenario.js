export const demoOrigin = [28.523, 77.365];

// The shared-drive route follows the expressway northeast of the map demo origin.
export const reportPoint = [28.5285, demoOrigin[1]];

export function noidaScenario(now) {
  const time = seconds => new Date(now + seconds * 1000).toISOString();
  return [
    ['cow', 3, 'verified', 28.5264, 77.3608, 'Sector 98', 90],
    ['dog', 2, 'pending', 28.5205, 77.3692, 'Sector 105'],
    ['buffalo', 1, 'verified', 28.5161, 77.3748, 'Sector 108', 480],
    ['horse', 1, 'resolved', 28.5329, 77.3521, 'Sector 96'],
    ['sheep', 5, 'verified', 28.5113, 77.3816, 'Sector 93', -120],
    ['goat', 2, 'pending', 28.5022, 77.3917, 'Sector 137'],
  ].map(([animalType, animalCount, status, lat, lng, address, expiry], i) => ({
    _id: 'demo-' + i, simulated: true, animalType, animalCount, status,
    location: { type: 'Point', coordinates: [lng, lat] },
    address: address + ', Noida', roadName: 'Noida–Greater Noida Expressway',
    source: ['ai','manual','patrol','fleet','ai','manual'][i],
    confidence: [0.93, null, null, null, 0.81, null][i],
    reportedAt: time(-600 - i * 60), expiresAt: expiry ? time(expiry) : null,
  }));
}
