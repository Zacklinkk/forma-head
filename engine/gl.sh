if [ -d "$PWD/build/mesa/usr/lib64/dri" ]; then
  export LD_LIBRARY_PATH="$PWD/build/mesa/usr/lib64${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
  export LIBGL_DRIVERS_PATH="$PWD/build/mesa/usr/lib64/dri"
  export LIBGL_ALWAYS_SOFTWARE=1
fi
