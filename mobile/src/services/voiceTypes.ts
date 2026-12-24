export type Listener = {
  partial: (text: string) => void;
  final: (text: string) => void;
  error: (message: string) => void;
};

export type Stop = () => void;
export function problem(code: string) {
  if (/not-allowed|denied|permission/.test(code)) return '没有麦克风或语音识别权限，请在设备设置中允许后重试。';
  if (code === 'network') return '系统识别服务无法连接，请检查网络，或改用文字。';
  if (code === 'audio-capture') return '未找到可用麦克风，请检查设备连接。';
  if (/no-speech|no-match/.test(code)) return '暂时没听清，点「继续说话」再试一次。';
  return '未能启动语音识别，请重试或改用文字。';
}
