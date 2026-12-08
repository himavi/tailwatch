# Build + test image for TailWatch: Node 22, JDK 17, Android SDK, emulator.
# Used on a Linux host (KVM needed only for the emulator). Not shipped in the app.
FROM node:22-bookworm

ENV DEBIAN_FRONTEND=noninteractive \
    ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk \
    JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64

RUN apt-get update && apt-get install -y --no-install-recommends \
      openjdk-17-jdk-headless unzip rsync curl ca-certificates \
      libpulse0 libgl1 libnss3 libxcomposite1 libxcursor1 libxi6 libxtst6 libasound2 libxdamage1 libxkbfile1 \
      aapt \
    && rm -rf /var/lib/apt/lists/*

RUN mkdir -p $ANDROID_HOME/cmdline-tools && cd /tmp \
    && curl -fsSLo clt.zip https://dl.google.com/android/repository/commandlinetools-linux-17093898_latest.zip \
    && unzip -q clt.zip -d $ANDROID_HOME/cmdline-tools && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
    && rm clt.zip

ENV PATH=$PATH:/opt/android-sdk/cmdline-tools/latest/bin:/opt/android-sdk/platform-tools:/opt/android-sdk/emulator

# Versions Expo SDK 58 / React Native 0.88 asks for (compileSdk 37, build-tools 37, NDK 27.1).
RUN yes | sdkmanager --licenses >/dev/null \
    && sdkmanager "platform-tools" "platforms;android-37" "build-tools;37.0.0" "ndk;27.1.12297006" "cmake;3.22.1" >/dev/null

# Headless emulator for install/launch and Fake Wallet tests (needs /dev/kvm on the host).
RUN sdkmanager "emulator" "system-images;android-35;google_apis;x86_64" >/dev/null

WORKDIR /work
