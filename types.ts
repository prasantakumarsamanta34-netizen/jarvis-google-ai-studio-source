export interface LogMessage {
  id: string;
  timestamp: string;
  source: 'SYSTEM' | 'USER' | 'AI';
  message: string;
}

export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR',
}

export interface AudioVisualizerData {
  frequencyData: Uint8Array;
}
