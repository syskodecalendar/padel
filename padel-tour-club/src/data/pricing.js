export const membershipPlans = [
  {
    name: 'Basic Player',
    price: 25,
    features: ['Access to court booking', 'Join open matches', 'Community tournaments', 'Player profile & match history'],
  },
  {
    name: 'Silver Membership',
    price: 45,
    badge: 'popular',
    features: ['20% discount on court booking', 'Priority booking access', '1 free match per month', 'Tournament registration discount'],
  },
  {
    name: 'Gold Membership',
    price: 75,
    features: ['30% discount on court bookings', 'Free tournament entry', 'Priority booking', 'Coaching discounts'],
  },
]

export const sessionPackages = [
  { name: '15 Matches Package', price: 101, oldPrice: 6.73, validFor: '3 months', features: ['15 sessions', 'Valid for 3 months', 'Lower cost per game'] },
  { name: '30 Matches Package', price: 180, oldPrice: 6.00, validFor: '6 months', badge: 'best-value', features: ['30 sessions', 'Valid for 6 months', 'Priority booking'] },
  { name: '45 Matches Package', price: 236, oldPrice: 5.24, validFor: '12 months', features: ['45 sessions', 'Best value package', 'Priority booking'] },
]
