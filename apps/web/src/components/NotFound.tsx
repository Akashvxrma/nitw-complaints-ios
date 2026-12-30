import { Link } from '@tanstack/react-router';

export function NotFound() {
  return (
    <div className="page-state">
      <h1>There is no page here</h1>
      <p>The address may be mistyped, or the page may have moved.</p>
      <Link to="/" className="button primary">See the complaints</Link>
    </div>
  );
}
