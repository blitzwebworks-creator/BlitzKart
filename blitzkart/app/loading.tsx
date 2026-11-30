export default function PageLoading() {
  return <section className="wrap route-loading" aria-busy="true" aria-label="Loading page">
    <span className="route-loading-kicker">BlitzKart</span>
    <span className="route-loading-title"/>
    <span className="route-loading-copy"/>
    <div className="route-loading-grid" aria-hidden="true">
      <span/><span/><span/><span/>
    </div>
  </section>;
}
