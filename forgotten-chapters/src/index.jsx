import React from 'react';
import { registerRoot, Composition, AbsoluteFill } from 'remotion';
import { Stage } from './Stage.jsx';
import { Overlay } from './overlay/Overlay.jsx';
import './fonts.js';

const Video = (p) => (<AbsoluteFill style={{ background: '#0b0908' }}><Stage shots={p.shots} />{p.clean ? null : <Overlay {...p} />}</AbsoluteFill>);
registerRoot(() => (<Composition id="short" component={Video} width={1080} height={1920} fps={30} durationInFrames={30} defaultProps={{ shots: [], words: [], cards: [], duration: 1 }}
  calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.duration * (props.export?.fps ?? 30)), fps: props.export?.fps ?? 30, width: props.export?.width ?? 1080, height: props.export?.height ?? 1920 })} />));
