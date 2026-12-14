cmake_minimum_required(VERSION 3.13)
project(instashot_parserhost)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Prefab packages published by React Native 0.88 (same targets RN links its own Hermes runtime with).
find_package(ReactAndroid REQUIRED CONFIG)
find_package(hermes-engine REQUIRED CONFIG)

add_library(instashot_parserhost SHARED src/main/cpp/ParserHost.cpp)

target_compile_options(instashot_parserhost PRIVATE -fexceptions -frtti -Wall -Werror)

# 16 KB page alignment (Google Play requirement for API 35+ targets).
target_link_options(instashot_parserhost PRIVATE "-Wl,-z,max-page-size=16384")

target_link_libraries(instashot_parserhost
  ReactAndroid::jsi
  hermes-engine::hermesvm
)
