function Container({ as: Component = 'div', className = '', children }) {
  return <Component className={`section-shell ${className}`}>{children}</Component>
}

export default Container
