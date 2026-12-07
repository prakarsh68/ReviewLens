"""Phase 7b - deep learning (course 4.1, 1.5): Keras LSTM and CNN+LSTM on padded integer sequences."""

from __future__ import annotations

import os

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
os.environ.setdefault("KERAS_BACKEND", "tensorflow")


def build_lstm(vocab_size: int, embed_dim: int = 128, max_len: int = 250):
    """(a) Embedding -> LSTM -> Dense(sigmoid). The LSTM reads the review as a sequence."""
    import keras
    from keras import layers

    model = keras.Sequential([
        keras.Input(shape=(max_len,), dtype="int32"),
        layers.Embedding(vocab_size, embed_dim),
        layers.SpatialDropout1D(0.3),
        layers.LSTM(64),
        layers.Dropout(0.3),
        layers.Dense(1, activation="sigmoid"),
    ], name="lstm")
    model.compile(optimizer="adam", loss="binary_crossentropy", metrics=["accuracy"])
    return model


def build_cnn_lstm(vocab_size: int, embed_dim: int = 128, max_len: int = 250):
    """(b) Embedding -> Conv1D -> MaxPool -> LSTM -> Dropout -> Dense.

    The convolution picks up local n-gram patterns ("not worth", "highly recommend"),
    pooling shortens the sequence, and the LSTM models the order of those patterns.
    """
    import keras
    from keras import layers

    model = keras.Sequential([
        keras.Input(shape=(max_len,), dtype="int32"),
        layers.Embedding(vocab_size, embed_dim),
        layers.SpatialDropout1D(0.3),
        layers.Conv1D(64, 5, activation="relu", padding="same"),
        layers.MaxPooling1D(4),
        layers.LSTM(64),
        layers.Dropout(0.4),
        layers.Dense(1, activation="sigmoid"),
    ], name="cnn_lstm")
    model.compile(optimizer="adam", loss="binary_crossentropy", metrics=["accuracy"])
    return model


def train(model, x_train, y_train, x_val, y_val, epochs: int = 6, batch_size: int = 128):
    import keras

    stop = keras.callbacks.EarlyStopping(monitor="val_loss", patience=2, restore_best_weights=True)
    hist = model.fit(x_train, y_train, validation_data=(x_val, y_val), epochs=epochs,
                     batch_size=batch_size, callbacks=[stop], verbose=2)
    return {k: [float(v) for v in vals] for k, vals in hist.history.items()}


def load(path):
    import keras

    return keras.models.load_model(path)
