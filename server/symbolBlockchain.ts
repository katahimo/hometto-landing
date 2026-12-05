import { PrivateKey } from 'symbol-sdk';
import { SymbolFacade } from 'symbol-sdk/symbol';
import { KeyPair } from 'symbol-sdk/symbol';

// Symbolテストネットの設定
const NETWORK = 'testnet';
const NODE_URL = process.env.SYMBOL_NODE_URL || 'https://sym-test-03.opening-line.jp:3001';
/** ノードが応答しないときにリクエストを待ち続けないための上限 */
const REQUEST_TIMEOUT_MS = 10_000;
/** 転送トランザクションのメッセージ上限（先頭 1 バイトはメッセージ種別） */
const MAX_MESSAGE_BYTES = 1023;

function fetchNode(path: string, init?: RequestInit) {
  return fetch(`${NODE_URL}${path}`, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}

/** 平文メッセージ（種別 0x00 + UTF-8）。上限を超える分は切り詰める */
function encodeMessage(message: string): Uint8Array {
  const body = Buffer.from(message, 'utf8').subarray(0, MAX_MESSAGE_BYTES);
  const bytes = new Uint8Array(body.length + 1);
  bytes.set(body, 1);
  return bytes;
}

/**
 * Symbol Facadeのインスタンスを取得
 */
export function getSymbolFacade(): SymbolFacade {
  return new SymbolFacade(NETWORK);
}

/**
 * 新しいアカウントを生成
 */
export function generateNewAccount() {
  const privateKey = PrivateKey.random();
  const keyPair = new KeyPair(privateKey);
  const facade = getSymbolFacade();
  const address = facade.network.publicKeyToAddress(keyPair.publicKey);
  
  return {
    privateKey: privateKey.toString(),
    publicKey: keyPair.publicKey.toString(),
    address: address.toString(),
  };
}

/**
 * 秘密鍵からアカウント情報を取得
 */
export function getAccountFromPrivateKey(privateKeyHex: string) {
  const privateKey = new PrivateKey(privateKeyHex);
  const keyPair = new KeyPair(privateKey);
  const facade = getSymbolFacade();
  const address = facade.network.publicKeyToAddress(keyPair.publicKey);
  
  return {
    privateKey: privateKey.toString(),
    publicKey: keyPair.publicKey.toString(),
    address: address.toString(),
  };
}

/**
 * ほめっとくん送信トランザクションを作成してブロックチェーンに記録
 * @param senderPrivateKey 送信者の秘密鍵
 * @param recipientAddress 受信者のアドレス
 * @param message メッセージ（スタンプの種類など）
 */
export async function recordTokenTransaction(
  senderPrivateKey: string,
  recipientAddress: string,
  message: string
): Promise<{ success: boolean; hash?: string; error?: string }> {
  try {
    const facade = getSymbolFacade();
    const privateKey = new PrivateKey(senderPrivateKey);
    const keyPair = new KeyPair(privateKey);
    
    // デッドラインを計算（現在時刻 + 2時間）
    const deadline = BigInt(Date.now()) + BigInt(2 * 60 * 60 * 1000);
    
    // トランザクションを作成
    const transaction = facade.transactionFactory.create({
      type: 'transfer_transaction_v1',
      signerPublicKey: keyPair.publicKey.toString(),
      fee: BigInt(1000000), // 0.001 XYM
      deadline,
      recipientAddress,
      message: encodeMessage(message),
    });
    
    // トランザクションに署名
    const signature = facade.signTransaction(keyPair, transaction);
    const jsonPayload = facade.transactionFactory.static.attachSignature(transaction, signature);
    
    // トランザクションをノードに送信
    const response = await fetchNode('/transactions', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(jsonPayload),
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('Transaction failed:', errorText);
      throw new Error(`Transaction failed: ${response.status}`);
    }
    
    return {
      success: true,
      hash: facade.hashTransaction(transaction).toString(),
    };
  } catch (error: any) {
    console.error('Failed to record token transaction:', error);
    return {
      success: false,
      error: error.message || 'Unknown error',
    };
  }
}

/**
 * ネットワークの状態を取得
 */
export async function getNetworkInfo(): Promise<{
  connected: boolean;
  height?: string;
  error?: string;
}> {
  try {
    const response = await fetchNode('/chain/info');
    
    if (!response.ok) {
      throw new Error('Failed to fetch network info');
    }
    
    const data = await response.json();
    
    return {
      connected: true,
      height: data.height,
    };
  } catch (error: any) {
    console.error('Failed to get network info:', error);
    return {
      connected: false,
      error: error.message || 'Unknown error',
    };
  }
}

/**
 * トランザクション履歴を取得
 * @param address アドレス
 */
export async function getTransactionHistory(address: string): Promise<Array<{
  hash: string;
  type: number;
  height: string;
  timestamp: string;
  message?: string;
}>> {
  try {
    const response = await fetchNode(
      `/transactions/confirmed?address=${encodeURIComponent(address)}&pageSize=10&order=desc`
    );
    
    if (!response.ok) {
      throw new Error('Failed to fetch transaction history');
    }
    
    const data = await response.json();
    
    return data.data.map((tx: any) => ({
      hash: tx.meta.hash,
      type: tx.transaction.type,
      height: tx.meta.height,
      timestamp: tx.meta.timestamp,
      // 先頭 1 バイト（メッセージ種別）を除いて読む
      message: tx.transaction.message ? Buffer.from(tx.transaction.message, 'hex').subarray(1).toString('utf8') : undefined,
    }));
  } catch (error) {
    console.error('Failed to get transaction history:', error);
    return [];
  }
}

/**
 * アカウントの残高を取得
 * @param address アドレス
 */
export async function getAccountBalance(address: string): Promise<{
  success: boolean;
  balance?: string;
  error?: string;
}> {
  try {
    const response = await fetchNode(`/accounts/${encodeURIComponent(address)}`);
    
    if (!response.ok) {
      throw new Error('Account not found or network error');
    }
    
    const data = await response.json();
    const mosaics = data.account.mosaics || [];
    
    // XYMモザイク（ネイティブ通貨）の残高を取得
    const xymMosaic = mosaics.find((m: any) => m.id === '6BED913FA20223F8');
    const balance = xymMosaic ? (BigInt(xymMosaic.amount) / BigInt(1000000)).toString() : '0';
    
    return {
      success: true,
      balance: `${balance} XYM`,
    };
  } catch (error: any) {
    console.error('Failed to get account balance:', error);
    return {
      success: false,
      error: error.message || 'Unknown error',
    };
  }
}
