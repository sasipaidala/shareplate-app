import { useEffect, useRef, useState } from "react";
import { RefreshCw, X, Upload, Camera as Lens } from "lucide-react";
import { createPortal } from "react-dom";

function stop(s) {
  s?.getTracks().forEach((t) => t.stop());
}
function explain(err) {
  return (
    {
      NotAllowedError:
        "Camera permission was denied. Check site permissions or upload a photo.",
      NotFoundError: "No camera was found. Upload a photo instead.",
      NotReadableError: "Camera busy. Close other camera apps and try again.",
      OverconstrainedError: "This camera is unavailable. Try the other lens.",
    }[err.name] || "Could not start the camera. Try again or upload a photo."
  );
}
export function Camera({ onClose, onUse, onUpload }) {
  const dialog = useRef(null),
    video = useRef(null),
    current = useRef(null);
  const [state, set] = useState("Starting camera…"),
    [photo, preview] = useState(null),
    [device, choose] = useState(""),
    [lenses, list] = useState([]),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    const leave = () => {
      stop(current.current);
      d.close();
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      stop(current.current);
      d.close();
    };
  }, []);
  useEffect(() => {
    if (photo) return;
    let disposed = false;
    const v = video.current;
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          set(
            "Camera requires a supported browser and a secure connection. Upload a photo instead.",
          );
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: device
            ? { deviceId: { exact: device } }
            : { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });
        if (disposed) {
          stop(stream);
          return;
        }
        current.current = stream;
        v.srcObject = stream;
        await v.play();
        if (disposed) return;
        set("");
        stream.getVideoTracks()[0].onended = () => {
          if (!disposed) set("Camera disconnected. Retry or upload a photo.");
        };
        const all = await navigator.mediaDevices
          .enumerateDevices?.()
          .catch(() => []);
        if (!disposed)
          list(
            (all || []).filter((d) => d.kind === "videoinput" && d.deviceId),
          );
      } catch (err) {
        if (!disposed) {
          stop(current.current);
          set(explain(err));
        }
      }
    };
    const timer = setTimeout(start, 0);
    return () => {
      disposed = true;
      clearTimeout(timer);
      stop(current.current);
      v.srcObject = null;
    };
  }, [device, photo, attempt]);
  function capture() {
    try {
      const v = video.current;
      if (!v.videoWidth || v.readyState < 2) throw Error();
      const c = document.createElement("canvas"),
        scale = Math.min(1, 1440 / Math.max(v.videoWidth, v.videoHeight));
      c.width = Math.round(scale * v.videoWidth);
      c.height = Math.round(scale * v.videoHeight);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      c.toBlob(
        (blob) => {
          if (!blob) {
            set("Capture failed. Retry or choose a file.");
            return;
          }
          const reader = new FileReader();
          reader.onload = () => preview({ blob, url: reader.result });
          reader.onerror = () => set("Capture failed. Try again.");
          reader.readAsDataURL(blob);
        },
        "image/jpeg",
        0.86,
      );
    } catch {
      set("Capture failed. Retry or choose a file.");
    }
  }
  function reset() {
    preview(null);
    set("Starting camera…");
    retry((n) => n + 1);
  }
  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby="camTitle"
      onCancel={onClose}
      className="camera"
    >
      <div className="camHead">
        <strong id="camTitle">
          {photo ? "Review your photo" : "Photograph food"}
        </strong>
        <button aria-label="Close camera" onClick={onClose}>
          <X />
        </button>
      </div>
      <div className="lens">
        {photo ? (
          <img src={photo.url} alt="Captured food preview" />
        ) : (
          <video
            muted
            playsInline
            autoPlay
            ref={video}
            aria-label="Camera preview"
          />
        )}
        {state && <p role="status">{state}</p>}
      </div>
      <div className="camActions">
        {photo ? (
          <>
            <button onClick={reset}>Retake</button>
            <button
              className="primary"
              onClick={() =>
                onUse(
                  new File([photo.blob], "capture.jpg", { type: "image/jpeg" }),
                )
              }
            >
              Use photo
            </button>
          </>
        ) : (
          <>
            <button onClick={onUpload}>
              <Upload size={18} />
              Upload
            </button>
            {state ? (
              <button onClick={reset}>Retry</button>
            ) : (
              <button
                className="shutter"
                aria-label="Capture photo"
                onClick={capture}
              >
                <Lens />
              </button>
            )}
            {lenses.length > 1 ? (
              <button
                onClick={() => {
                  const id = current.current
                    ?.getVideoTracks()[0]
                    ?.getSettings().deviceId;
                  choose(
                    lenses[
                      (lenses.findIndex((l) => l.deviceId === id) + 1) %
                        lenses.length
                    ].deviceId,
                  );
                  reset();
                }}
              >
                <RefreshCw size={17} />
                Flip
              </button>
            ) : (
              <button onClick={onClose}>Cancel</button>
            )}
          </>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
