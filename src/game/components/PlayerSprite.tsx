/**
 * The character: a cartoon cockchafer (May bug) standing upright, drawn in CSS
 * (styles/player.css). Shared by the local player and remote players. Faces right;
 * `data-direction="left"` on the parent flips it.
 */
export default function PlayerSprite() {
  return (
    <div className="player__sprite">
      <div className="player__antenna" />
      <div className="player__head" />
      <div className="player__thorax" />
      <div className="player__body" />
      <div className="player__arm" />
      <div className="player__leg player__leg--back" />
      <div className="player__leg player__leg--front" />
    </div>
  );
}
