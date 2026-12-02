import type { CharacterEmotion, CharacterState } from '../game/character';
import { getAssetPath } from '../assets/manifest';
import { KURUMI_EMOTION_ASSETS } from '../assets/kurumi';

export type CharacterPanelProps = {
  name?: string; mood?: string; message?: string; trust?: number;
  character?: CharacterState; onAccept?: () => void; onReject?: () => void; disabled?: boolean; defeated?: boolean;
};
const EMOTIONS: Record<CharacterEmotion, string> = { calm: '平静', focused: '专注', excited: '兴奋', worried: '担忧', desperate: '焦急', relieved: '安心' };
export function CharacterPanel({ name = '久留美', mood = '专注', message = '先稳住节奏，市场会给出答案。', trust = 68, character, onAccept, onReject, disabled = false, defeated = false }: CharacterPanelProps) {
  const recommendation = character?.lastRecommendation;
  const emotion = character?.emotion ?? 'focused';
  const portrait = defeated ? 'expression.jiurumi.exhausted' : KURUMI_EMOTION_ASSETS[emotion];
  const emotionLabel = defeated ? '疲惫' : character ? EMOTIONS[emotion] : mood;
  return <section className={`game-card character-card emotion-${emotion}`} data-emotion={emotion}>
    <div className="card-heading"><div><small className="eyebrow">FIELD PARTNER</small><h2>{name}</h2></div><span className="character-status">陪伴中</span></div>
    <div className={`character-portrait character-portrait--art emotion-${emotion}`}><div className="portrait-ring" aria-hidden="true" /><img className="kurumi-portrait" src={getAssetPath(portrait)} width={512} height={448} alt={`${name} · ${emotionLabel}`} draggable={false} /><span><i className="status-dot" />{defeated ? '休息中' : '在线'}</span></div>
    <small className="character-mood">当前状态 · {emotionLabel}</small>
    <p className="character-message" aria-live="polite">“{message}”</p>
    {recommendation && <div className="character-recommendation">
      <strong>关注 {recommendation.pair} · {recommendation.action === 'long' ? '观察做多机会' : recommendation.action === 'short' ? '观察做空机会' : '先观察'}</strong>
      <p>{recommendation.reason}</p>
      <small>建议时价格 {recommendation.referencePrice?.toLocaleString('en-US', { maximumSignificantDigits: 6 })}</small>
      {recommendation.accepted === null ? <div className="recommendation-actions"><button type="button" onClick={onAccept} disabled={disabled || !onAccept}>一起观察</button><button type="button" onClick={onReject} disabled={disabled || !onReject}>暂不采纳</button></div> : <p className="recommendation-response">{recommendation.accepted ? '已采纳 · 仅切换观察币种' : '已拒绝 · 保持你的判断'}</p>}
      {recommendation.priceReturnPercent !== undefined && <p className="recommendation-outcome">观察回看：价格变化 {recommendation.priceReturnPercent >= 0 ? '+' : ''}{recommendation.priceReturnPercent.toFixed(2)}%<small> · 建议后 8 秒的价格变化</small></p>}
    </div>}
    <div className="meter-label"><span>{character ? '建议采纳率' : '信任度'}</span><b>{character ? Math.round(character.acceptedRecommendations / Math.max(1, character.acceptedRecommendations + character.rejectedRecommendations) * 100) : trust}%</b></div><div className="meter"><span style={{ width: `${character ? character.acceptedRecommendations / Math.max(1, character.acceptedRecommendations + character.rejectedRecommendations) * 100 : Math.max(0, Math.min(100, trust))}%` }} /></div>
    {character && <small className="recommendation-count">采纳 {character.acceptedRecommendations} 次 · 拒绝 {character.rejectedRecommendations} 次</small>}
    <div className="character-tip">✦ 她会在重大波动前给你提示</div>
  </section>;
}
