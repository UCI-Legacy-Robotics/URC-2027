import { tiles } from '@renderer/components/video-feed/source'
import { VideoFeed } from '@renderer/components/video-feed/VideoFeed'

/**
 * Video tiles filling their own window, meant for another monitor: every camera, or the
 * ones in `views` (chosen with the top bar's camera toggles).
 */
export function VideoScreen({ views }: { views?: readonly string[] }): React.JSX.Element {
  return (
    <main className="min-h-0 flex-1 overflow-auto">
      <div className="grid h-full auto-rows-fr grid-cols-[repeat(auto-fit,minmax(24rem,1fr))] gap-px bg-border">
        {tiles
          .filter((tile) => !views || views.includes(tile))
          .map((tile) => (
            <VideoFeed key={tile} tile={tile} />
          ))}
      </div>
    </main>
  )
}
