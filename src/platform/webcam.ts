import { colors } from '../theme';

/** Abre la cámara del computador en un cuadro de diálogo. Devuelve null si se cancela. */
export async function takeWebcamPhoto(): Promise<Blob | null> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } });
  } catch {
    throw new Error('No se encontró una cámara disponible. Elige la foto desde un archivo.');
  }
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('style', `border:0;border-radius:20px;padding:16px;width:min(720px,92vw);box-sizing:border-box;background:${colors.surfaceSoft}`);
    const video = document.createElement('video');
    video.autoplay = true;
    video.muted = true;
    video.srcObject = stream;
    video.setAttribute('style', 'width:100%;border-radius:12px;background:#000;display:block');
    const row = document.createElement('div');
    row.setAttribute('style', 'display:flex;gap:10px;justify-content:flex-end;margin-top:14px');

    const finish = (photo: Blob | null) => {
      stream.getTracks().forEach((t) => t.stop());
      dialog.close();
      dialog.remove();
      resolve(photo);
    };
    const button = (label: string, look: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.setAttribute('style', `min-height:44px;padding:0 18px;border-radius:12px;font:700 15px system-ui;cursor:pointer;${look}`);
      b.onclick = onClick;
      row.append(b);
    };
    button('Cancelar', `background:#fff;border:1.5px solid ${colors.blue};color:${colors.blue}`, () => finish(null));
    button('Tomar foto', `background:${colors.pink};border:0;color:${colors.text}`, () => {
      if (!video.videoWidth) return;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')!.drawImage(video, 0, 0);
      canvas.toBlob(finish, 'image/jpeg', 0.95);
    });
    dialog.oncancel = (e) => {
      e.preventDefault();
      finish(null);
    };
    dialog.append(video, row);
    document.body.append(dialog);
    dialog.showModal();
  });
}
