/**
 * Generates a beautiful SVG avatar based on a user's initials
 * @param {string} firstName 
 * @param {string} lastName 
 * @returns {string} SVG string
 */
const generateAvatar = (firstName, lastName) => {
  const fInitial = firstName ? firstName.trim().charAt(0).toUpperCase() : '';
  const lInitial = lastName ? lastName.trim().charAt(0).toUpperCase() : '';
  const initials = (fInitial + lInitial) || 'U';

  // Harmonious modern color palette
  const colors = [
    '#FF5252', '#FF4081', '#E040FB', '#7C4DFF', '#536DFE',
    '#448AFF', '#40C4FF', '#18FFFF', '#64FFDA', '#69F0AE',
    '#B2FF59', '#EEFF41', '#FFFF00', '#FFD740', '#FFAB40',
    '#FF6E40'
  ];
  
  // Deterministic color assignment based on initials charcodes
  const charCodeSum = initials.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const baseColor = colors[charCodeSum % colors.length];

  // Using a nice gradient between the base color and a darker hue for depth
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
      <defs>
        <linearGradient id="avatarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:${baseColor};stop-opacity:1" />
          <stop offset="100%" style="stop-color:#1E293B;stop-opacity:1" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="56" fill="url(#avatarGrad)" stroke="#F8FAFC" stroke-width="4"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="44" font-weight="bold" fill="#F8FAFC">${initials}</text>
    </svg>
  `.trim();
};

module.exports = { generateAvatar };
