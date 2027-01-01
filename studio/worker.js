import * as tf from "@tensorflow/tfjs";
import {
  BasicPitch,
  noteFramesToTime,
  outputToNotesPoly,
} from "@spotify/basic-pitch";
import model from "../node_modules/@spotify/basic-pitch/model/model.json";
import weights from "../node_modules/@spotify/basic-pitch/model/group1-shard1of1.bin";
onmessage = async ({ data }) => {
  try {
    await tf.setBackend("cpu");
    const bp = new BasicPitch(
      tf.loadGraphModel(
        tf.io.fromMemory(
          model.modelTopology,
          model.weightsManifest[0].weights,
          weights.buffer,
        ),
      ),
    );
    let f = [],
      o = [];
    await bp.evaluateModel(
      data,
      (a, b) => {
        f.push(...a);
        o.push(...b);
      },
      (p) => postMessage({ p }),
    );
    let notes = noteFramesToTime(outputToNotesPoly(f, o, 0.5, 0.3, 7));
    postMessage({
      rows: notes.map((n) => [
        Math.max(n.startTimeSeconds, 0),
        n.startTimeSeconds + n.durationSeconds,
        n.pitchMidi,
        n.amplitude,
      ]),
    });
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
