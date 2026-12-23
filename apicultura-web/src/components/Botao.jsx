export default function Botao({ variante = 'secundario', type = 'button', className = '', ...props }) {
  const classes = ['botao', `botao--${variante}`, className].filter(Boolean).join(' ')
  return <button type={type} className={classes} {...props} />
}
