// El secreto del JWT es obligatorio en producción.
const secret = process.env.JWT_SECRET;
if (!secret && process.env.NODE_ENV === 'production') {
  throw new Error('Falta la variable de entorno JWT_SECRET');
}
module.exports = secret || 'secreto_solo_para_desarrollo_local';
