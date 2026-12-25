import { CreationContext, CreationDialog, type CreationTool } from "./creation/creation-dialog";
import { Activity, useEffect, useId, useRef, useState } from "react";
import { useComicProject, type ComicProject, type ComicProjectOptions } from "@/hooks/use-comic-project";
import { useStudioSave } from "@/hooks/use-studio-save";
import { StudioIdContext } from "./studio-ids";
import { ColorPageContext } from "./colors/color-page";
import { useProjectTab } from "./projects/project-tab";
import { LayersPanel } from "./layers-panel";
import { NumberPreviewProvider } from "./number-preview";
import { StudioAccount } from "./account/studio-account";
import { StudioAgentProvider } from "./agent/studio-agent";
import { StudioAnnotationContext, useStudioAnnotationMode } from "./agent/annotations/mode";
import { StudioSidebar } from "./agent/sidebar";
import { TraceCanvasProvider } from "./agent/trace-canvas";
import { useAgentConversations } from "./agent/use-agent-conversations";
import { StudioDialogs } from "./studio-dialogs";
import { StoryStudio, useStoryStudio } from "./script/story-studio";
import { StudioHeader } from "./studio-header";
import type { StudioDialog } from "./studio-header";
import { StudioLayout } from "./studio-layout";
import { StudioMessage } from "./studio-message";
import { MangaEditorContext, useMangaEditor } from "./bubbles/use-manga-editor";
import { useImagePlacement } from "./use-image-placement";
import { useLayerPanel } from "./use-layer-panel";
import { useStudioReview } from "./use-studio-review";
import { useStudioShortcuts } from "./use-studio-shortcuts";
import { useStudioTextDraft } from "./use-studio-text-draft";
import { Workspace } from "./workspace";
import type { StudioPanel } from "./workspace";
import type { CanvasTool } from "./comic-canvas";

type Props = ComicProjectOptions & { conversation?: string | null };

export function ComicStudio({ conversation, ...options }: Props) {
  const project = useComicProject(options);
  const tab = useProjectTab(project, options.storageKey);
  const id = useId();
  if (tab?.script && !project.ready) return <StudioMessage><p role="status">Ouverture du brouillon…</p></StudioMessage>;
  // Garder les sauvegardes actives, suspendre les raccourcis et les effets du canevas masqué.
  return (
    <StudioIdContext value={id}>
      <Activity mode={tab && !tab.active ? "hidden" : "visible"}>
        <StudioAgentProvider>
          <NumberPreviewProvider>
            <StudioEditor project={project} conversation={conversation} ownerId={tab?.ownerId} />
          </NumberPreviewProvider>
        </StudioAgentProvider>
      </Activity>
    </StudioIdContext>
  );
}

function StudioEditor({ project, conversation, ownerId }: { project: ComicProject; conversation?: string | null; ownerId?: string }) {
  const [creation, setCreation] = useState<CreationTool | null>(null);
  const [dialog, setDialog] = useState<StudioDialog | null>(null);
  const [tool, setTool] = useState<CanvasTool>("select");
  const [panel, setPanel] = useState<StudioPanel | null>(conversation === undefined ? null : "properties");
  const [agent, setAgent] = useState(conversation !== undefined);
  const [aspectPreference, setAspectPreference] = useState<boolean>();
  const [showMeasurements, setShowMeasurements] = useState(false);
  const [imageEditId, setImageEditId] = useState<string | null>(null);
  function openChat() {
    setAgent(true);
    setPanel("properties");
  }
  const agentConversations = useAgentConversations({
    draftKey: project.draftKey,
    ready: project.ready,
    agent,
    open: panel === "properties",
    focus: conversation,
    onOpen: openChat,
  });
  const preview = useStudioReview(project, agentConversations);
  const { editor, readOnly } = preview;
  const save = useStudioSave(editor, ownerId);
  const story = useStoryStudio(editor, dialog === "script", () => setDialog("script"), pageId => {
    if (pageId) preview.locate(pageId, []);
    if (!agentConversations.current && !agentConversations.draftId) agentConversations.start();
    setDialog(null);
    openChat();
  });
  const annotations = useStudioAnnotationMode(preview.page, preview.showing
    ? [...preview.showing.pages, ...editor.comic.pages] : editor.comic.pages, openChat);
  const layerPanel = useLayerPanel(editor, () => {
    setTool("select");
    setPanel(null);
  });
  const textDraft = useStudioTextDraft(editor, preview.page, !agent && !readOnly);
  const fileInput = useRef<HTMLInputElement>(null);
  const importLayer = useRef<{ layerId?: string; inside?: boolean }>({});
  const { layer } = editor;
  const keepAspect = aspectPreference ?? (layer?.kind !== "panel" && layer?.kind !== "image");
  const editingImage =
    !readOnly && tool === "select" && layer?.kind === "image" && layer.id === imageEditId && !layer.locked && !layer.hidden
      ? layer
      : undefined;
  if (imageEditId && !editingImage) setImageEditId(null);
  const placement = useImagePlacement(editingImage);
  const imageAdjustment = editingImage ? { layer: editingImage, placement } : undefined;

  useEffect(() => {
    if (conversation !== undefined) {
      setAgent(true);
      setPanel("properties");
    }
  }, [conversation]);

  function chooseImages(layerId?: string, inside = false) {
    if (readOnly || (layerId && editor.protectedLayerIds.has(layerId))) return;
    const input = fileInput.current;
    if (!input) return;
    importLayer.current = { layerId, inside };
    input.multiple = !layerId || inside;
    input.click();
  }

  const closePanel = () => setPanel(null);
  const manga = useMangaEditor(editor, !readOnly && !annotations.active && tool === "select", closePanel);
  const toggleMeasurements = () => setShowMeasurements((previous) => !previous);
  function editImage(id: string | null) {
    setImageEditId(id);
    if (id) {
      setTool("select");
      closePanel();
    }
  }

  useStudioShortcuts(editor, setTool, {
    blocked: dialog !== null || creation !== null || annotations.active,
    readOnly,
    layerActions: layerPanel.actions,
    removePoint: manga?.mode ? manga.remove : undefined,
    imageAdjustment,
    toggleMeasurements,
    dismiss: () => {
      if (manga?.mode) return manga.choose();
      if (textDraft.field?.bubble.getSnapshot()) {
        textDraft.field.bubble.onChange(null);
        return;
      }
      closePanel();
      if (layer && editor.frame && layer.id !== editor.frame.id) editor.selectLayer(editor.frame.id);
      else if (editingImage) setImageEditId(null);
      else editor.selectLayer(editor.parentGroup?.id ?? null);
    },
  });

  const content = (
    <StudioAnnotationContext value={annotations}>
      <CreationContext value={setCreation}>
        <StudioHeader editor={editor} save={save} openDialog={setDialog} />
        <MangaEditorContext value={manga}>
          <TraceCanvasProvider page={preview.page} onVisit={({ pageId, layerIds, reviewId }) => {
            preview.locate(pageId, layerIds, reviewId);
            setTool("select");
            setImageEditId(null);
            closePanel();
          }}>
            <StudioLayout
              left={(
                <LayersPanel
                  editor={editor}
                  layerPanel={layerPanel}
                  account={<StudioAccount selection={agentConversations} readOnly={readOnly} importImages={editor.importImages} />}
                  open={panel === "layers"}
                  onClose={closePanel}
                  review={preview.review}
                  pendingPages={preview.pendingPages}
                  page={preview.page}
                  readOnly={readOnly}
                  layerChanges={preview.layerChanges}
                  onSelectPage={preview.selectPage}
                  onSelectionChange={(keepOpen) => {
                    setTool("select");
                    if (!keepOpen) closePanel();
                  }}
                  onImport={() => chooseImages()}
                />
              )}
              right={(
                <StudioSidebar
                  key={editor.draftKey}
                  agent={agent}
                  onMode={setAgent}
                  readOnly={readOnly}
                  registerReview={preview.register}
                  reviewPageId={preview.showing ? preview.page.id : undefined}
                  agentConversations={agentConversations}
                  editor={editor}
                  keepAspect={keepAspect}
                  adjustingImage={!!imageAdjustment}
                  textDraft={textDraft.field}
                  onToggleAspect={() => setAspectPreference(!keepAspect)}
                  onEditImage={editImage}
                  open={panel === "properties"}
                  onClose={closePanel}
                  onImport={chooseImages}
                />
              )}
              closePanel={panel ? closePanel : undefined}
            >
              <Workspace
                agent={agent}
                showProperties={() => setAgent(false)}
                editor={editor}
                page={preview.page}
                textDraft={textDraft.field}
                readOnly={readOnly}
                review={preview.review}
                showReview={preview.showReview}
                selectPage={preview.selectPage}
                keepAspect={keepAspect}
                tool={annotations.active ? "select" : tool}
                setTool={setTool}
                showMeasurements={showMeasurements}
                toggleMeasurements={toggleMeasurements}
                panel={panel}
                togglePanel={(next) => setPanel(panel === next ? null : next)}
                imageAdjustment={imageAdjustment}
                onSelectLayer={(id, toggle) => {
                  // A canvas selection can unmount the text field on pointerdown, before blur.
                  textDraft.commit();
                  if (id && toggle) editor.selectEntry(id, true, "canvas");
                  else editor.selectLayer(id);
                }}
                onEditImage={editImage}
                onImport={chooseImages}
              />
            </StudioLayout>
          </TraceCanvasProvider>
        </MangaEditorContext>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (!files.length) return;
            void editor.importImages(files, importLayer.current);
            setTool("select");
            closePanel();
          }}
        />
        {dialog && (
          <StudioDialogs
            key={typeof dialog === "string" ? dialog : dialog.rename}
            editor={editor}
            save={save}
            dialog={dialog}
            onLocate={(pageId, ids) => {
              preview.locate(pageId, ids);
              setTool("select");
              setImageEditId(null);
              setAgent(false);
              closePanel();
              setDialog(null);
            }}
            onClose={() => setDialog(null)}
          />
        )}
        {creation && !readOnly && (
          <CreationDialog tool={creation} editor={editor} close={(applied) => {
            setCreation(null);
            if (applied) {
              setTool("select");
              setAgent(false);
              closePanel();
            }
          }} />
        )}
      </CreationContext>
    </StudioAnnotationContext>
  );
  return <StoryStudio value={story}><ColorPageContext value={preview.page}>{content}</ColorPageContext></StoryStudio>;
}
