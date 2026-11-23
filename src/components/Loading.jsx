export default function Loading({ message = '불러오는 중...' }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" />
      {message}
    </div>
  );
}
