import { useState } from 'react';

export function DeleteResults({ onDeleteAll }: { onDeleteAll: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  return <>
        {!confirmDelete ? (
          <button type="button" className="link" onClick={() => setConfirmDelete(true)}>Delete everything</button>
        ) : (
          <div className="confirm" role="alertdialog" aria-labelledby="del-q">
            <p id="del-q">Delete every picture, movement record and setting from this session?</p>
            <button type="button" onClick={onDeleteAll}>Delete everything</button>
            <button type="button" onClick={() => setConfirmDelete(false)}>Keep them</button>
          </div>
        )}
  </>;
}
