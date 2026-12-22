export const ICON_OPTIONS = [
  { key: 'sparkles', label: 'Sparkles', emoji: '✨', group: 'Services' },
  { key: 'droplets', label: 'Water wash', emoji: '💧', group: 'Services' },
  { key: 'spray-can', label: 'Foam', emoji: '🫧', group: 'Services' },
  { key: 'brush', label: 'Brush', emoji: '🧽', group: 'Services' },
  { key: 'wind', label: 'Air dry', emoji: '💨', group: 'Services' },
  { key: 'sofa', label: 'Interior', emoji: '🪑', group: 'Services' },
  { key: 'sun', label: 'Polish', emoji: '☀️', group: 'Services' },
  { key: 'shield-check', label: 'Protection', emoji: '🛡️', group: 'Services' },
  { key: 'car-front', label: 'Car', emoji: '🚗', group: 'Vehicles' },
  { key: 'scooter', label: 'Scooter', emoji: '🛵', group: 'Vehicles' },
  { key: 'motorcycle', label: 'Motorcycle', emoji: '🏍️', group: 'Vehicles' },
  { key: 'bike', label: 'Bicycle', emoji: '🚲', group: 'Vehicles' },
  { key: 'truck', label: 'Truck', emoji: '🚚', group: 'Vehicles' },
  { key: 'tractor', label: 'Tractor', emoji: '🚜', group: 'Vehicles' },
  { key: 'rickshaw', label: 'Auto rickshaw', emoji: '🛺', group: 'Vehicles' },
  { key: 'bus', label: 'Bus', emoji: '🚌', group: 'Vehicles' },
  { key: 'van', label: 'Van', emoji: '🚐', group: 'Vehicles' },
  { key: 'construction', label: 'Heavy equipment', emoji: '🚧', group: 'Vehicles' },
  { key: 'package', label: 'Other', emoji: '📦', group: 'Vehicles' },
] as const;

export type IconKey = (typeof ICON_OPTIONS)[number]['key'];

const ICON_BY_KEY = Object.fromEntries(ICON_OPTIONS.map((item) => [item.key, item])) as Record<string, (typeof ICON_OPTIONS)[number]>;

export function getIconEmoji(key: string | null | undefined, fallback = '📦') {
  return (key && ICON_BY_KEY[key]?.emoji) || fallback;
}

export function getIconLabel(key: string | null | undefined) {
  return (key && ICON_BY_KEY[key]?.label) || 'Other';
}

export function defaultVehicleIcon(category: string) {
  const defaults: Record<string, IconKey> = {
    car: 'car-front',
    bike: 'motorcycle',
    scooter: 'scooter',
    scooty: 'scooter',
    motorcycle: 'motorcycle',
    bicycle: 'bike',
    truck: 'truck',
    tractor: 'tractor',
    auto: 'rickshaw',
    auto_rickshaw: 'rickshaw',
    bus: 'bus',
    van: 'van',
  };
  return defaults[category] ?? 'package';
}
