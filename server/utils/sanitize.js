// Strip Mongo operator keys ($...) and dotted keys from user input (NoSQL injection hardening).
const clean = (v) => {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object' && !Buffer.isBuffer(v)) {
    for (const k of Object.keys(v)) {
      if (k.startsWith('$') || k.includes('.')) delete v[k];
      else v[k] = clean(v[k]);
    }
  }
  return v;
};
export const sanitizeInput = (req, res, next) => {
  if (req.body) req.body = clean(req.body);
  if (req.query) clean(req.query);
  if (req.params) clean(req.params);
  next();
};
