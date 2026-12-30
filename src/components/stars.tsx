export function Stars({ rating, count, sample = false }: { rating: number; count?: number; sample?: boolean }) {
  return (
    <span className="stars" role="img" aria-label={`${rating} out of 5${count === undefined ? "" : `, ${count} ${sample ? "sample " : ""}${count === 1 ? "review" : "reviews"}`}`}>
      <span className="stars-row"><span style={{ width: `${(rating / 5) * 100}%` }} /></span>
      {count !== undefined && <small>{rating.toFixed(1)} ({count})</small>}
    </span>
  );
}
