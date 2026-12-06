import { useEffect, useRef } from "react";
import { TriangleAlert, Usb, X } from "lucide-react";

export function ConnectionHelp({ onClose }: { onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-labelledby="help-title"
      onCancel={onClose}
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.target === event.currentTarget &&
          (event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom)
        )
          onClose();
      }}
    >
      <button
        autoFocus
        className="icon-button modal-close"
        onClick={onClose}
        aria-label="Fechar ajuda"
      >
        <X size={21} />
      </button>
      <span className="section-icon">
        <Usb size={26} />
      </span>
      <h2 id="help-title">Do USB ao gráfico.</h2>
      <ol>
        <li>
          Abra o painel em <strong>localhost</strong> no Chrome ou Edge com Web
          Serial.
        </li>
        <li>
          Conecte o ESP32 com um cabo USB de dados. O firmware deve estar
          instalado no GPIO27, enviando JSON a cada 500 ms.
        </li>
        <li>
          Feche o <strong>Monitor Serial e o Plotter Serial do Arduino</strong>,
          além de outras abas usando a mesma porta.
        </li>
        <li>
          Clique em <strong>Conectar ESP32</strong> e selecione a porta. A
          comunicação usa <strong>115200 baud</strong>.
        </li>
      </ol>
      <div className="notice warning">
        <TriangleAlert size={18} />
        <p>
          A porta autorizada pode ser reconectada, mas o navegador não
          identifica automaticamente o FSR. Em celulares, USB serial depende do
          navegador e da plataforma.
        </p>
      </div>
      <p className="muted">
        Se nenhum dado chegar, confira cabo, driver USB, firmware e permissões
        da porta. Dados ficam apenas na memória da aba: exporte o CSV antes de
        fechar.
      </p>
      <button className="button primary" onClick={onClose}>
        Entendi
      </button>
    </dialog>
  );
}
