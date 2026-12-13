import RichText from './RichText'
import { Link } from 'react-router-dom'

function VideoCard({ video }) {
  return (
    <Link className="video-card" to={`/video/${video.id}`} aria-label={`مشاهده ویدیو: ${video.title}`}>
      <div className="video-thumb">
        <img src={video.cover} alt="" loading="lazy" />
        <span className="video-play" aria-hidden="true">▶</span>
        {video.duration && <span className="video-duration">{video.duration}</span>}
      </div>
      <div className="video-body">
        {video.category && <span className="video-category">{video.category}</span>}
        <h3>{video.title}</h3>
        <p><RichText text={video.description} compact /></p>
        <span className="video-link liquid-glass-action">تماشای ویدیو <span className="liquid-glass-action-arrow" aria-hidden="true">←</span></span>
      </div>
    </Link>
  )
}

export default VideoCard
