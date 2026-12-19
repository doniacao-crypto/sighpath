"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { CameraView } from "./CameraView";
import { CalibrationStage } from "./CalibrationStage";
import { HistoryPanel } from "./HistoryPanel";
import { HomeStage, type CameraOption } from "./HomeStage";
import { PatientPanel } from "./PatientPanel";
import { TabBar } from "./TabBar";
import { ProtocolResults } from "./ProtocolResults";
import { ProtocolStage } from "./ProtocolStage";
import { TestStage } from "./TestStage";
import type { ProtocolSession } from "../lib/types";

import { predictGaze, type GazeModel } from "../lib/features";
import {
  addPatient,
  deletePatient,
  loadPatients,
  patientById,
  patientLabel,
  patientsOwnedBy,
  isValidPupilDistanceCm,
  pupilDistanceScale,
  sessionsForPatient,
} from "../lib/patients";
import { AdminPanel } from "./AdminPanel";
import { Notifications } from "./Notifications";
import { ReportPanel } from "./ReportPanel";
import { canModerate } from "../lib/accountRules";
import { AuthPanel } from "./AuthPanel";
import { ScreenSizeSetup } from "./ScreenSizeSetup";
import { DistanceCheck } from "./DistanceCheck";
import type { DistanceStatus } from "../lib/distance";
import {
  loadScreenSizeCm,
  readScreenResolution,
  type ScreenSizeCm,
} from "../lib/display";
import { currentUser, logout } from "../lib/client/api";
import type { AuthUser } from "../lib/accountRules";
import { drawLandmarks, type NormalizedLandmark } from "../lib/landmarks";
import type { EyeSample, Patient } from "../lib/types";
import { VisionTracker } from "../lib/vision";

/** Where the finished sessions are kept. Nothing leaves the browser. */
const SESSION_STORAGE_KEY = "sightpath.sessions";
/** The patient whose runs the history shows, remembered between visits. */
const SELECTED_PATIENT_STORAGE_KEY = "sightpath.selectedPatientId";
/** The camera the operator picked last, so a restart does not lose it. */
const CAMERA_STORAGE_KEY = "sightpath.cameraId";
/** How many sessions are kept before the oldest ones are dropped. */
const MAX_STORED_SESSIONS = 20;

/** The saccade protocol's defaults, taken from the desktop configuration. */
const SACADE_SETTINGS = {
  numTrials: 20,
  type: "horizontal" as const,
  eccentricitiesDeg: [10],
  randomizeDirection: true,
  randomizeTiming: true,
  seed: 20260101,
  fixationDurationMs: 1000,
  gapDurationMs: 200,
  targetDurationMs: 1000,
  responseWindowMs: 800,
};

/** The fixation protocol's defaults: a twenty second hold, as the desktop uses. */
const FIXATION_SETTINGS = { durationSeconds: 20 };

/** The validation protocol's defaults: the nine point grid of the desktop test. */
const VALIDATION_SETTINGS = {
  pattern: "grid_9" as const,
  marginPercent: 0.15,
  samplesPerPoint: 30,
  pointDurationMs: 2000,
  settlingMs: 500,
};

/** The views the tabs open. */
type Tab = "home" | "patients" | "history" | "report" | "admin";

type Stage =
  | "home"
  | "calibration"
  | "test"
  | "saccade"
  | "fixation"
  | "validation"
  | "results";

/** A position on the stage, in pixels. */
export interface GazePoint {
  x: number;
  y: number;
}

/** What a stage is told about one camera frame. */
export interface StageFrame {
  /** Camera clock, in seconds. */
  timestamp: number;
  /** The newest eye sample, or null when the camera has not produced one yet. */
  sample: EyeSample | null;
  /** The newest gaze estimate in stage pixels, or null when there is no estimate. */
  gaze: GazePoint | null;
  /** The tracked landmarks of the newest frame, for the debug overlay. */
  landmarks: readonly NormalizedLandmark[] | null;
  /** Stage size in pixels. */
  width: number;
  height: number;
}

/**
 * The hooks a stage installs on the app.
 *
 * The camera animation loop runs outside React's render cycle, so the stages are
 * driven through these callbacks instead of through props: the app calls them on
 * every frame and every draw, and the stages keep their own state in refs.
 */
export interface StageController {
  onFrame(frame: StageFrame): void;
  onDraw(
    context: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void;
}

/** Narrowing guard for the sessions read back from storage. */
function isStoredSession(value: unknown): value is ProtocolSession {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<ProtocolSession>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.startedAt === "string" &&
    typeof candidate.durationSeconds === "number" &&
    typeof candidate.metrics === "object" &&
    candidate.metrics !== null
  );
}

/**
 * The sessions stored before the other protocols existed have no protocol field; they were
 * all pursuit runs.
 */
function restoreStoredSession(value: ProtocolSession): ProtocolSession {
  const candidate = value as Partial<ProtocolSession> & { protocol?: string };
  if (candidate.protocol) return value;
  return { ...candidate, protocol: "pursuit" } as ProtocolSession;
}

export function App() {
  const [stage, setStage] = useState<Stage>("home");
  const [tab, setTab] = useState<Tab>("home");
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [model, setModel] = useState<GazeModel | null>(null);
  const [session, setSession] = useState<ProtocolSession | null>(null);
  const [history, setHistory] = useState<ProtocolSession[]>([]);
  const [signedInUser, setSignedInUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [trackerError, setTrackerError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [calibrationRun, setCalibrationRun] = useState(0);
  // This computer's physical screen size, set once on first use.
  const [screenSizeCm, setScreenSizeCm] = useState<ScreenSizeCm | null>(null);
  const [screenSizeChecked, setScreenSizeChecked] = useState(false);
  // The real camera capture size, reported when the camera opens; null until then.
  const [cameraResolution, setCameraResolution] = useState<{
    width: number;
    height: number;
  } | null>(null);

  // Resources shared by every stage.
  const trackerRef = useRef<VisionTracker | null>(null);
  const modelRef = useRef<GazeModel | null>(null);
  const sampleRef = useRef<EyeSample | null>(null);
  const gazeRef = useRef<GazePoint | null>(null);
  const landmarksRef = useRef<readonly NormalizedLandmark[] | null>(null);
  // The distance between the two irises in the newest camera picture, for the distance check.
  const interPupilPxRef = useRef<number | null>(null);
  // The newest distance check result from the Home readout; null until a face is seen.
  const [distanceStatusValue, setDistanceStatusValue] =
    useState<DistanceStatus | null>(null);
  const stageSizeRef = useRef({ width: 0, height: 0 });
  const calibrationSizeRef = useRef({ width: 0, height: 0 });
  const readInterPupilPx = useCallback(() => interPupilPxRef.current, []);
  const readFrameWidthPx = useCallback(() => stageSizeRef.current.width, []);
  const controllerRef = useRef<StageController | null>(null);
  const cameraHostRef = useRef<HTMLDivElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const detectRequestRef = useRef(0);

  useEffect(() => {
    modelRef.current = model;
  }, [model]);

  /* Cameras ------------------------------------------------------------- */

  const enumerateCameras = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const devices = await navigator.mediaDevices.enumerateDevices();
    // Before the operator grants access the devices carry no id, so there is nothing
    // that could be selected; they are listed again once the permission is there.
    const inputs = devices.filter(
      (device) => device.kind === "videoinput" && device.deviceId !== ""
    );
    setCameras(
      inputs.map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `Camera ${index + 1}`,
      }))
    );
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem(CAMERA_STORAGE_KEY);
    if (saved) setDeviceId(saved);
  }, []);

  // The screen size is read from this computer's storage once; until it is saved, the
  // setup prompt is shown instead of the app.
  useEffect(() => {
    setScreenSizeCm(loadScreenSizeCm());
    setScreenSizeChecked(true);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const requestAccess = async () => {
      try {
        // The preview opens its own stream, but the labels of the devices are only
        // readable once the operator has granted access, so the permission is asked
        // for up front and the stream is released again straight away.
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
        });
        stream.getTracks().forEach((track) => track.stop());
        if (!cancelled) await enumerateCameras();
      } catch {
        if (!cancelled) {
          setCameraError(
            "The camera could not be opened. Allow the camera for this site in the browser, then start again."
          );
        }
      }
    };

    void requestAccess();
    return () => {
      cancelled = true;
    };
  }, [enumerateCameras]);

  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media?.addEventListener) return;
    const handleChange = () => {
      void enumerateCameras();
    };
    media.addEventListener("devicechange", handleChange);
    return () => media.removeEventListener("devicechange", handleChange);
  }, [enumerateCameras]);

  useEffect(() => {
    if (cameras.length === 0) return;
    const known = cameras.some((camera) => camera.deviceId === deviceId);
    if (known) return;
    const fallback = cameras[0].deviceId;
    setDeviceId(fallback);
    try {
      window.localStorage.setItem(CAMERA_STORAGE_KEY, fallback);
    } catch {
      setStorageError("This browser refused to remember the chosen camera.");
    }
  }, [cameras, deviceId]);

  const handleDeviceChange = useCallback((nextDeviceId: string) => {
    setDeviceId(nextDeviceId);
    try {
      window.localStorage.setItem(CAMERA_STORAGE_KEY, nextDeviceId);
    } catch {
      setStorageError("This browser refused to remember the chosen camera.");
    }
  }, []);

  /* Eye tracker ---------------------------------------------------------- */

  useEffect(() => {
    let disposed = false;

    VisionTracker.create()
      .then((tracker) => {
        if (disposed) {
          tracker.close();
          return;
        }
        trackerRef.current = tracker;
      })
      .catch((error: unknown) => {
        setTrackerError(
          error instanceof Error
            ? `The eye tracker could not be started: ${error.message}`
            : "The eye tracker could not be started."
        );
      });

    return () => {
      disposed = true;
      trackerRef.current?.close();
      trackerRef.current = null;
    };
  }, []);

  /* Per-frame plumbing ---------------------------------------------------- */

  /**
   * The preview owns the camera, so the tracker is fed from the preview instead of
   * from a second camera stream. A canvas preview is copied into an offscreen
   * canvas first, because the stage draws its overlay on top of the preview and
   * the landmarks must not see those marks.
   */
  const captureSource = useCallback(():
    HTMLVideoElement | HTMLCanvasElement | null => {
    const host = cameraHostRef.current;
    if (!host) return null;

    const video = host.querySelector("video");
    if (video instanceof HTMLVideoElement && video.readyState >= 2)
      return video;

    const canvas = host.querySelector("canvas");
    if (canvas instanceof HTMLCanvasElement) {
      let copy = offscreenRef.current;
      if (!copy) {
        copy = document.createElement("canvas");
        offscreenRef.current = copy;
      }
      if (copy.width !== canvas.width) copy.width = canvas.width;
      if (copy.height !== canvas.height) copy.height = canvas.height;
      const context = copy.getContext("2d");
      if (context) {
        context.drawImage(canvas, 0, 0);
        return copy;
      }
    }

    return null;
  }, []);

  /** Turns the newest eye sample into a gaze position, clamped to the stage. */
  const applySample = useCallback((sample: EyeSample | null) => {
    sampleRef.current = sample;
    const currentModel = modelRef.current;
    if (!currentModel || !sample) {
      gazeRef.current = null;
      return;
    }
    const estimate = predictGaze(currentModel, sample);
    const { width, height } = stageSizeRef.current;
    // The model was fitted on the pixels of the stage it was calibrated on, so the
    // estimate is scaled when the stage has a different size now.
    const calibration = calibrationSizeRef.current;
    const scaleX =
      calibration.width > 0 && width > 0 ? width / calibration.width : 1;
    const scaleY =
      calibration.height > 0 && height > 0 ? height / calibration.height : 1;
    const scaledX = estimate.x * scaleX;
    const scaledY = estimate.y * scaleY;
    gazeRef.current =
      width > 0 && height > 0
        ? {
            x: Math.min(Math.max(scaledX, 0), width),
            y: Math.min(Math.max(scaledY, 0), height),
          }
        : { x: scaledX, y: scaledY };
  }, []);

  const handleFrame = useCallback(
    (timestamp: number) => {
      const tracker = trackerRef.current;
      if (tracker) {
        const source = captureSource();
        if (source) {
          detectRequestRef.current += 1;
          const requestId = detectRequestRef.current;
          void tracker
            .detect(source, timestamp * 1000)
            .then((result) => {
              // A slow detection must not overwrite the sample of a newer frame.
              if (requestId !== detectRequestRef.current) return;
              landmarksRef.current = result?.landmarks ?? null;
              interPupilPxRef.current = result?.interPupilPx ?? null;
              applySample(result ? result.sample : null);
            })
            .catch(() => {
              // A failed detection simply means this frame has no eye sample.
            });
        }
      }

      const { width, height } = stageSizeRef.current;
      controllerRef.current?.onFrame({
        timestamp,
        sample: sampleRef.current,
        gaze: gazeRef.current,
        landmarks: landmarksRef.current,
        width,
        height,
      });
    },
    [applySample, captureSource]
  );

  const handleDraw = useCallback(
    (context: CanvasRenderingContext2D, width: number, height: number) => {
      stageSizeRef.current = { width, height };
      // The tracked points are drawn first, so the stage's own overlay sits on top of them.
      drawLandmarks(context, landmarksRef.current, width, height);
      controllerRef.current?.onDraw(context, width, height);
    },
    []
  );

  const handleCameraError = useCallback((message: string) => {
    setCameraError(message);
  }, []);

  /** Keep the size of the stage the model was fitted on, so the estimate can be scaled. */
  const handleModelReady = useCallback((fitted: GazeModel) => {
    calibrationSizeRef.current = { ...stageSizeRef.current };
    setModel(fitted);
  }, []);

  /* Sessions -------------------------------------------------------------- */

  const persistHistory = useCallback((sessions: ProtocolSession[]) => {
    try {
      window.localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify(sessions)
      );
    } catch {
      setStorageError("This browser refused to store the session history.");
    }
  }, []);

  // The signed-in account comes from the server. Patients are still stored in this browser,
  // filed under the account's id, so an account sees only the patients it added.
  useEffect(() => {
    let cancelled = false;
    void currentUser().then((result) => {
      if (cancelled) return;
      setSignedInUser(result.ok ? result.user : null);
      setAuthChecked(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signedInId = signedInUser?.id ?? null;

  useEffect(() => {
    if (signedInId === null) {
      setPatients([]);
      return;
    }
    const owned = patientsOwnedBy(loadPatients(), signedInId);
    setPatients(owned);
    const selected = window.localStorage.getItem(SELECTED_PATIENT_STORAGE_KEY);
    if (selected && owned.some((patient) => patient.id === selected)) {
      setSelectedPatientId(selected);
    }
  }, [signedInId]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setHistory(
          parsed
            .filter(isStoredSession)
            .map(restoreStoredSession)
            .slice(0, MAX_STORED_SESSIONS)
        );
      }
    } catch {
      setStorageError("The stored session history could not be read.");
    }
  }, []);

  const handleSessionComplete = useCallback(
    (completed: ProtocolSession) => {
      // The run belongs to the patient who was selected when it was made. A pursuit run is
      // corrected for that patient's pupil distance, as the desktop does: the degree error
      // is scaled by 63 mm / pupil distance, and the distance used is kept on the run.
      const patient = patientById(patients, selectedPatientId);
      const pupilDistanceCm = patient?.pupilDistanceCm;
      const correctable =
        pupilDistanceCm !== undefined &&
        isValidPupilDistanceCm(pupilDistanceCm);
      let filed: ProtocolSession = completed;
      if (selectedPatientId !== null) {
        filed = { ...completed, patientId: selectedPatientId };
      }
      if (correctable && filed.protocol === "pursuit") {
        filed = {
          ...filed,
          pupilDistanceCm,
          metrics: {
            ...filed.metrics,
            accuracyDegrees:
              filed.metrics.accuracyDegrees *
              pupilDistanceScale(pupilDistanceCm),
          },
        };
      }
      const next = [filed, ...history].slice(0, MAX_STORED_SESSIONS);
      setHistory(next);
      persistHistory(next);
      setSession(filed);
      setStage("results");
    },
    [history, patients, persistHistory, selectedPatientId]
  );

  const handleSelectPatient = useCallback((id: string | null) => {
    setSelectedPatientId(id);
    try {
      if (id === null) {
        window.localStorage.removeItem(SELECTED_PATIENT_STORAGE_KEY);
      } else {
        window.localStorage.setItem(SELECTED_PATIENT_STORAGE_KEY, id);
      }
    } catch {
      setStorageError("This browser refused to remember the selected patient.");
    }
  }, []);

  // The handlers work on the full stored list, so one account never overwrites another's
  // patients; the panel only ever shows the signed-in account's slice of it.
  const handleAddPatient = useCallback(
    (input: { name: string; pupilDistanceCm: number }) => {
      if (signedInId === null) return;
      const result = addPatient(loadPatients(), {
        ...input,
        ownerId: signedInId,
      });
      if (!result) {
        setStorageError("This browser refused to store the patient list.");
        return;
      }
      setPatients(patientsOwnedBy(result.patients, signedInId));
      handleSelectPatient(result.patient.id);
    },
    [handleSelectPatient, signedInId]
  );

  const handleDeletePatient = useCallback(
    (id: string) => {
      if (signedInId === null) return;
      const next = deletePatient(loadPatients(), id);
      if (!next) {
        setStorageError("This browser refused to update the patient list.");
        return;
      }
      setPatients(patientsOwnedBy(next, signedInId));
      if (selectedPatientId === id) handleSelectPatient(null);
    },
    [handleSelectPatient, selectedPatientId, signedInId]
  );

  const handleSignedIn = useCallback((user: AuthUser) => {
    setSignedInUser(user);
  }, []);

  const handleSignOut = useCallback(async () => {
    await logout();
    setSignedInUser(null);
    setSelectedPatientId(null);
    setTab("home");
    setStage("home");
  }, []);

  const handleDeleteSession = useCallback(
    (id: string) => {
      const next = history.filter((entry) => entry.id !== id);
      setHistory(next);
      persistHistory(next);
    },
    [history, persistHistory]
  );

  /* Render ---------------------------------------------------------------- */

  const cameraStage =
    tab === "home" && (stage === "calibration" || stage === "test");
  // Only the runs filed under this account's patients are shown or counted. Runs with no
  // patient belong to no account and are not shown.
  const ownedIds = new Set(patients.map((patient) => patient.id));
  const accountHistory = history.filter(
    (session) =>
      session.patientId !== undefined && ownedIds.has(session.patientId)
  );
  const visibleHistory = sessionsForPatient(accountHistory, selectedPatientId);
  const selectedPatient = patientById(patients, selectedPatientId);
  // Calibration and tests need the selected patient's pupil distance; without it the
  // degree measurements cannot be corrected for that patient.
  const hasCalibratablePatient =
    selectedPatient !== null &&
    selectedPatient.pupilDistanceCm !== undefined &&
    isValidPupilDistanceCm(selectedPatient.pupilDistanceCm);
  const runCounts = accountHistory.reduce<Record<string, number>>(
    (counts, session) => {
      if (!session.patientId) return counts;
      counts[session.patientId] = (counts[session.patientId] ?? 0) + 1;
      return counts;
    },
    {}
  );

  if (!authChecked) {
    return (
      <div className="sp-app">
        <main className="sp-main">
          <p className="sp-text-dim">Checking your sign-in…</p>
        </main>
      </div>
    );
  }

  if (signedInUser === null) {
    return (
      <div className="sp-app">
        <header className="sp-header">
          <div className="sp-brand">
            <span className="sp-brand-mark">SightPath</span>
            <span className="sp-brand-tag">
              Research build — not clinically validated
            </span>
          </div>
        </header>
        <main className="sp-main">
          <AuthPanel onSignedIn={handleSignedIn} />
        </main>
      </div>
    );
  }

  if (screenSizeCm === null) {
    return (
      <div className="sp-app">
        <header className="sp-header">
          <div className="sp-brand">
            <span className="sp-brand-mark">SightPath</span>
          </div>
        </header>
        <main className="sp-main">
          {screenSizeChecked ? (
            <ScreenSizeSetup onSaved={setScreenSizeCm} />
          ) : (
            <p className="sp-text-dim">
              Loading this computer&apos;s settings…
            </p>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="sp-app">
      <header className="sp-header">
        <div className="sp-brand">
          <span className="sp-brand-mark">SightPath</span>
          <span className="sp-brand-tag">
            Research build — not clinically validated
          </span>
        </div>
        <div className="sp-header-patient">
          <span className="sp-header-patient-label">Patient</span>
          <span className="sp-header-patient-name">
            {patientLabel(selectedPatient)}
          </span>
        </div>
        <div className="sp-tabs-row">
          <Notifications />
          <TabBar
            tabs={[
              { id: "home", label: "Home" },
              { id: "patients", label: "Patients" },
              { id: "history", label: "History" },
              { id: "report", label: "Report" },
              ...(canModerate(signedInUser.role)
                ? [{ id: "admin", label: "Admin" }]
                : []),
            ]}
            active={tab}
            onSelect={(id) => setTab(id as Tab)}
          />
        </div>
        <div className="sp-account">
          <span className="sp-account-name">{signedInUser.username}</span>
          <button
            type="button"
            className="sp-button"
            onClick={() => void handleSignOut()}
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="sp-main">
        {cameraError !== null && (
          <div className="sp-notice sp-notice--error">
            <span className="sp-notice-title">Camera problem</span>
            <p>{cameraError}</p>
          </div>
        )}

        {trackerError !== null && (
          <div className="sp-notice sp-notice--error">
            <span className="sp-notice-title">Tracker problem</span>
            <p>{trackerError}</p>
          </div>
        )}

        {storageError !== null && (
          <div className="sp-notice sp-notice--warn">
            <span className="sp-notice-title">Storage problem</span>
            <p>{storageError}</p>
          </div>
        )}

        {cameraStage && (
          <div className="sp-camera-wrap">
            <div className="sp-camera" ref={cameraHostRef}>
              <CameraView
                active
                deviceId={deviceId}
                facingMode="user"
                onResolution={setCameraResolution}
                onFrame={handleFrame}
                onDraw={handleDraw}
                onError={handleCameraError}
              />
            </div>
            <p className="sp-camera-note">
              The camera picture is processed in this browser. No video and no
              measurement is sent anywhere.
            </p>
          </div>
        )}

        {tab === "home" && stage === "home" && (
          <HomeStage
            distanceOk={distanceStatusValue === "ok"}
            cameraResolution={cameraResolution}
            screenResolution={readScreenResolution()}
            distanceReadout={
              selectedPatient?.pupilDistanceCm !== undefined ? (
                <DistanceCheck
                  readInterPupilPx={readInterPupilPx}
                  readFrameWidthPx={readFrameWidthPx}
                  pupilDistanceCm={selectedPatient.pupilDistanceCm}
                  onStatus={setDistanceStatusValue}
                />
              ) : null
            }
            cameras={cameras}
            deviceId={deviceId}
            hasModel={model !== null}
            hasPatient={hasCalibratablePatient}
            onDeviceChange={handleDeviceChange}
            onStartCalibration={() => {
              if (hasCalibratablePatient) setStage("calibration");
            }}
            onStartTest={() => setStage("test")}
            onStartProtocol={(protocol) =>
              setStage(
                protocol === "saccade"
                  ? "saccade"
                  : protocol === "fixation"
                    ? "fixation"
                    : "validation"
              )
            }
          />
        )}

        {tab === "home" && stage === "calibration" && (
          <CalibrationStage
            key={calibrationRun}
            controllerRef={controllerRef}
            onModelReady={handleModelReady}
            onContinue={() => setStage("test")}
            onCancel={() => setStage("home")}
            onRestart={() => setCalibrationRun((run) => run + 1)}
          />
        )}

        {tab === "home" && stage === "test" && (
          <TestStage
            controllerRef={controllerRef}
            model={model}
            screenSizeCm={screenSizeCm}
            onComplete={handleSessionComplete}
            onCancel={() => setStage("home")}
          />
        )}

        {tab === "home" && stage === "saccade" && (
          <ProtocolStage
            protocol="saccade"
            settings={SACADE_SETTINGS}
            model={model}
            deviceId={deviceId}
            calibrationSize={calibrationSizeRef.current}
            screenSizeCm={screenSizeCm}
            onComplete={handleSessionComplete}
            onCancel={() => setStage("home")}
          />
        )}

        {tab === "home" && stage === "fixation" && (
          <ProtocolStage
            protocol="fixation"
            settings={FIXATION_SETTINGS}
            model={model}
            deviceId={deviceId}
            calibrationSize={calibrationSizeRef.current}
            screenSizeCm={screenSizeCm}
            onComplete={handleSessionComplete}
            onCancel={() => setStage("home")}
          />
        )}

        {tab === "home" && stage === "validation" && (
          <ProtocolStage
            protocol="validation"
            settings={VALIDATION_SETTINGS}
            model={model}
            deviceId={deviceId}
            calibrationSize={calibrationSizeRef.current}
            screenSizeCm={screenSizeCm}
            onComplete={handleSessionComplete}
            onCancel={() => setStage("home")}
          />
        )}

        {tab === "home" && stage === "results" && session !== null && (
          <ProtocolResults
            protocol={session.protocol}
            session={session}
            onRunAnother={() => setStage("test")}
            onHome={() => setStage("home")}
          />
        )}

        {tab === "patients" && (
          <PatientPanel
            patients={patients}
            selectedPatientId={selectedPatientId}
            runCounts={runCounts}
            onSelect={handleSelectPatient}
            onAdd={handleAddPatient}
            onDelete={handleDeletePatient}
          />
        )}

        {tab === "history" && (
          <HistoryPanel
            sessions={visibleHistory}
            patientLabel={patientLabel(selectedPatient)}
            hasPatient={selectedPatient !== null}
            onShowPatients={() => setTab("patients")}
            onDelete={handleDeleteSession}
          />
        )}

        {tab === "report" && <ReportPanel role={signedInUser.role} />}

        {tab === "admin" && canModerate(signedInUser.role) && (
          <AdminPanel role={signedInUser.role} selfId={signedInUser.id} />
        )}
      </main>

      <footer className="sp-footer">
        <p>
          SightPath keeps every measurement and every patient label in this
          browser only, on this computer. Accounts are local to this browser and
          do not protect against anyone who can use this computer; there is no
          server-side storage.
        </p>
        <p>
          The thresholds shown here are provisional and have not been clinically
          validated.
        </p>
      </footer>
    </div>
  );
}
