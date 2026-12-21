"use client";

import { ExternalLink, Layers, Pin, Trash2 } from "lucide-react";
import { useMediCard } from "@/components/MediCardProvider";
import { WorkspaceHubPanel } from "@/components/WorkspaceHubPanel";
import { safeExternalUrl } from "@/lib/safeUrl";

export default function WorkspacePage() {
  const {
    workspaceToken,
    selectedFacility,
    handleWorkspaceAuthExpired,
    requestConfirm,
    pinLink,
    deleteLink,
    workspaceLinks,
    reconnectGoogle,
    setGlobalError,
  } = useMediCard();

  return (
    <div>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">Google Workspace</p>
          <h1>Google Workspace Hub</h1>
          <p className="muted">
            Direct access to Gmail, Calendar, Tasks, Meet spaces, Google Sheets, and Google Docs with pinned artifact bookmarks.
          </p>
        </div>
      </div>

      {!workspaceToken ? (
        <article className="panel">
          <div className="panel-heading">
            <div className="icon-tile">
              <Layers size={18} />
            </div>
            <div>
              <h3>Google Workspace authorization required</h3>
              <p>Sign in with your Google account to load live Gmail, Drive, Calendar, Tasks, and Meet data.</p>
            </div>
          </div>
          <button
            type="button"
            className="primary-button"
            onClick={() => void reconnectGoogle().catch((e) => setGlobalError(String(e)))}
          >
            Connect Google Workspace
          </button>
        </article>
      ) : (
        <div className="workspace-page-stack">
          <WorkspaceHubPanel
            workspaceToken={workspaceToken}
            onAuthExpired={handleWorkspaceAuthExpired}
            onRequestConfirm={requestConfirm}
            onPinLink={pinLink}
            selectedFacilityLabel={
              selectedFacility ? `${selectedFacility.name}, ${selectedFacility.address}` : undefined
            }
          />

          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile green">
                <Pin size={18} />
              </div>
              <div>
                <h3>Pinned Workspace Artifacts</h3>
                <p>Bookmarks saved to your clinician profile in Firestore.</p>
              </div>
            </div>
            {workspaceLinks.length === 0 ? (
              <div className="empty-state-box">
                <Pin size={16} />
                <p>No pinned Workspace items yet. Click Pin on any email, event, task, Meet room, Sheet, or Doc above.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {workspaceLinks.map((link) => (
                  <li key={link.id} className="ws-item compact">
                    <div className="ws-item-head">
                      <b>
                        <Pin size={12} /> {link.title}
                      </b>
                      <small>{link.kind.toUpperCase()}</small>
                    </div>
                    <div className="ws-item-actions">
                      {safeExternalUrl(link.externalUrl) && (
                        <a
                          href={safeExternalUrl(link.externalUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-button"
                        >
                          <ExternalLink size={12} /> Open
                        </a>
                      )}
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => void deleteLink(link.id)}
                      >
                        <Trash2 size={12} /> Unpin
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>
      )}
    </div>
  );
}
